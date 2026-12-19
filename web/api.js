
// ------------------------------------------------------------ api
window.setup = async (name, dur) => {
  await ready;
  DUR = dur;
  camera.fov = 60; camera.updateProjectionMatrix();
  current = S[name]();
  return true;
};
window.frame = (t) => {
  current(t);
  renderer.render(scene, camera);
  return canvas.toDataURL('image/jpeg', 0.92);
};
window.isReady = true;
