export async function startAR(session, { byId, targets, begin, move, capture, updateHud, getRun, measure }) {
  const gl = document.createElement('canvas').getContext('webgl', { xrCompatible: true, alpha: true });
  if (!gl) throw new Error('WebGL unavailable');
  await gl.makeXRCompatible();
  const layer = new XRWebGLLayer(session, gl);
  session.updateRenderState({ baseLayer: layer });
  const [floor, viewer] = await Promise.all([
    session.requestReferenceSpace('local-floor'),
    session.requestReferenceSpace('viewer')
  ]);
  const hits = await session.requestHitTestSource({ space: viewer });
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, `
      uniform mat4 projection, view;
      uniform vec3 position;
      void main() {
        vec4 camera = view * vec4(position, 1.0);
        gl_Position = projection * camera;
        gl_PointSize = clamp(115.0 / max(0.1, -camera.z), 14.0, 85.0);
      }`],
    [gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform vec3 color;
      void main() {
        if (distance(gl_PointCoord, vec2(0.5)) > 0.48) discard;
        gl_FragColor = vec4(color, 1.0);
      }`]
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const uniforms = Object.fromEntries(['projection', 'view', 'position', 'color'].map(
    (name) => [name, gl.getUniformLocation(program, name)]
  ));
  const place = byId('place');
  const pickup = byId('pickup');
  const exit = byId('exit');
  let hit;
  let origin;
  let facing;
  let tracked = false;
  const preventSelect = (event) => event.preventDefault();
  byId('arControls').addEventListener('beforexrselect', preventSelect);

  place.onclick = () => {
    if (!hit || !facing || origin) return;
    origin = { position: hit, forward: facing };
    hits.cancel();
    begin('ar');
    place.disabled = true;
  };
  pickup.onclick = () => { if (tracked && origin) capture(); };
  exit.onclick = () => session.end().catch(() => {});
  const ended = new Promise((resolve) => session.addEventListener('end', () => {
    byId('arControls').removeEventListener('beforexrselect', preventSelect);
    place.onclick = pickup.onclick = exit.onclick = null;
    place.disabled = pickup.disabled = true;
    gl.deleteProgram(program);
    resolve();
  }, { once: true }));

  function frame(_time, xrFrame) {
    session.requestAnimationFrame(frame);
    const pose = xrFrame.getViewerPose(floor);
    tracked = Boolean(pose);
    if (!origin) {
      const surface = xrFrame.getHitTestResults(hits)[0]?.getPose(floor)?.transform;
      hit = surface && surface.matrix[5] > 0.9 ? surface.position : null;
      place.disabled = !hit || !tracked;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!pose) {
      pickup.disabled = true;
      if (origin) byId('status').textContent = 'Tracking paused. Scan the area to resume.';
      return;
    }
    const transform = pose.transform;
    const hx = -transform.matrix[8], hz = -transform.matrix[10];
    const magnitude = Math.hypot(hx, hz);
    if (magnitude > 0.1) facing = [hx / magnitude, hz / magnitude];
    let point = hit && !origin ? [hit.x, hit.y + .02, hit.z] : null;
    if (origin) {
      const [fx, fz] = origin.forward;
      const x = transform.position.x - origin.position.x;
      const z = transform.position.z - origin.position.z;
      move([-fz * x + fx * z, -fx * x - fz * z]);
      const run = getRun();
      const heading = facing ?? origin.forward;
      updateHud([-fz * heading[0] + fx * heading[1], -fx * heading[0] - fz * heading[1]]);
      pickup.disabled = run.index >= targets.length;
      if (!pickup.disabled && measure().distance <= .85) {
        const [tx, tz] = targets[run.index];
        point = [origin.position.x - fz * tx - fx * tz, origin.position.y + .32,
          origin.position.z + fx * tx - fz * tz];
      }
    }
    if (!point) return;
    gl.useProgram(program);
    gl.uniform3fv(uniforms.position, point);
    gl.uniform3fv(uniforms.color, origin ? [1, .53, .22] : [.35, .96, .75]);
    for (const view of pose.views) {
      const viewport = layer.getViewport(view);
      gl.viewport(viewport.x, viewport.y, viewport.width, viewport.height);
      gl.uniformMatrix4fv(uniforms.projection, false, view.projectionMatrix);
      gl.uniformMatrix4fv(uniforms.view, false, view.transform.inverse.matrix);
      gl.drawArrays(gl.POINTS, 0, 1);
    }
  }
  session.requestAnimationFrame(frame);
  return ended;
}
