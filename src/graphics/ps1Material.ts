import * as THREE from 'three';

// Shared live uniform controlling PlayStation 1 GTE fixed-point vertex snapping / gelatinous wobble!
export const ps1ShaderUniforms = {
  uPs1Wobble: { value: 0.0 }, // 0.0 = off, 1.0 = authentic PSX vertex snap jitter
  uSnapRes: { value: new THREE.Vector2(155, 115) },
};

export function setPS1WobbleEnabled(enabled: boolean): void {
  ps1ShaderUniforms.uPs1Wobble.value = enabled ? 1.0 : 0.0;
}

export function makePS1Lambert(params: THREE.MeshLambertMaterialParameters): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial(params);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPs1Wobble = ps1ShaderUniforms.uPs1Wobble;
    shader.uniforms.uSnapRes = ps1ShaderUniforms.uSnapRes;
    shader.vertexShader =
      `uniform float uPs1Wobble;\nuniform vec2 uSnapRes;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      if (uPs1Wobble > 0.5 && gl_Position.w > 0.001) {
        vec2 ndc = gl_Position.xy / gl_Position.w;
        ndc = floor(ndc * uSnapRes + 0.5) / uSnapRes;
        gl_Position.xy = ndc * gl_Position.w;
      }`
    );
  };
  return mat;
}
