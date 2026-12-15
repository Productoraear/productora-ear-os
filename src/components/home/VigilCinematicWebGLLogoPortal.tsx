'use client';

import React, { useEffect, useRef } from 'react';

interface VigilCinematicProps {
  activeVertical?: string;
  verticalColor?: string;
}

function hexToRgb(hex: string = '#ecb613'): [number, number, number] {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
  if (isNaN(bigint)) return [0.925, 0.714, 0.075];
  const r = ((bigint >> 16) & 255) / 255;
  const g = ((bigint >> 8) & 255) / 255;
  const b = (bigint & 255) / 255;
  return [r, g, b];
}

/**
 * VigilCinematicWebGLLogoPortal
 * Inspirado en HorizonX Vigil: escena viva en WebGL con atmósfera de pasaje medieval,
 * piedra procedural iluminada por luna fría y brasa cromática según el Viaje del Cliente.
 * Desacoplado del hilo principal, sin bloqueo, acelerado por hardware con degradación elegante.
 */
export function VigilCinematicWebGLLogoPortal({ activeVertical = 'default', verticalColor = '#ecb613' }: VigilCinematicProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const colorRef = useRef<[number, number, number]>(hexToRgb(verticalColor));

  useEffect(() => {
    colorRef.current = hexToRgb(verticalColor);
  }, [verticalColor]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl');
    if (!gl) return;

    const vsSource = `
      attribute vec2 position;
      void main() {
        gl_Position = vec4(position, 0.0, 1.0);
      }
    `;

    const fsSource = `
      precision highp float;
      uniform vec2 u_resolution;
      uniform float u_time;
      uniform vec2 u_mouse;
      uniform vec3 u_vertical_color;

      // Generador de sillería y relieve de piedra procedural estilo Vigil (siglo XIV)
      float stonePattern(vec2 p) {
        vec2 grid = fract(p * 3.5) - 0.5;
        vec2 id = floor(p * 3.5);
        float d = length(grid);
        float mortar = smoothstep(0.42, 0.48, max(abs(grid.x), abs(grid.y)));
        return (1.0 - mortar) * (0.85 + 0.15 * sin(id.x * 12.0 + id.y * 3.7));
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_resolution.xy;
        vec2 p = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.x, u_resolution.y);

        float t = u_time * 0.2;

        // Atmósfera nocturna de páramo Vigil: luna fría pálida cenital + brasa del viaje del cliente
        vec3 colNightVoid = vec3(0.012, 0.012, 0.02); // #030305 base
        vec3 colPaleMoon  = vec3(0.65, 0.75, 0.9);   // Luz de luna fría
        vec3 colVertical  = u_vertical_color;        // Brasa viva de la vertical activa

        // Portal circular de entrada (el arco del castillo donde vive la vertical)
        float r = length(p);
        float arch = smoothstep(0.75, 0.2, r);

        // Textura sutil de piedra en los márgenes
        float stone = stonePattern(p + vec2(0.0, t * 0.05));

        // Pulsación de la brasa central en la vertical
        float emberPulse = sin(t * 3.0) * 0.1 + 0.9;
        float emberGlow = smoothstep(0.45, 0.0, r) * emberPulse;

        // Luz de luna descendente
        float moonRay = smoothstep(1.2, -0.2, p.y + sin(p.x * 2.0 + t) * 0.15) * 0.15;

        vec3 color = colNightVoid;
        color += colPaleMoon * moonRay * stone * 0.35;
        color += colVertical * emberGlow * 0.65;

        // Viñeteado exterior profundo
        color *= (1.0 - smoothstep(0.5, 1.4, r));

        gl_FragColor = vec4(color, 0.75);
      }
    `;

    function createShader(glCtx: WebGLRenderingContext, type: number, source: string) {
      const shader = glCtx.createShader(type);
      if (!shader) return null;
      glCtx.shaderSource(shader, source);
      glCtx.compileShader(shader);
      if (!glCtx.getShaderParameter(shader, glCtx.COMPILE_STATUS)) {
        glCtx.deleteShader(shader);
        return null;
      }
      return shader;
    }

    const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    const positions = new Float32Array([
      -1.0, -1.0,
       1.0, -1.0,
      -1.0,  1.0,
      -1.0,  1.0,
       1.0, -1.0,
       1.0,  1.0,
    ]);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

    const posAttrLoc = gl.getAttribLocation(program, 'position');
    const uResLoc = gl.getUniformLocation(program, 'u_resolution');
    const uTimeLoc = gl.getUniformLocation(program, 'u_time');
    const uMouseLoc = gl.getUniformLocation(program, 'u_mouse');
    const uVerticalColorLoc = gl.getUniformLocation(program, 'u_vertical_color');

    let animId: number | null = null;
    const startTime = performance.now();
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isVisible = true;
    let isTabActive = document.visibilityState === 'visible';

    const resize = () => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        gl?.viewport(0, 0, canvas.width, canvas.height);
      }
    };

    const drawFrame = (elapsedSec: number) => {
      if (!gl) return;
      gl.useProgram(program);
      gl.enableVertexAttribArray(posAttrLoc);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.vertexAttribPointer(posAttrLoc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(uResLoc, canvas.width, canvas.height);
      gl.uniform1f(uTimeLoc, elapsedSec);
      gl.uniform2f(uMouseLoc, 0.5, 0.5);
      if (uVerticalColorLoc) {
        gl.uniform3f(uVerticalColorLoc, colorRef.current[0], colorRef.current[1], colorRef.current[2]);
      }

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const stopLoop = () => {
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    };

    const render = (now: number) => {
      if (reducedMotionQuery.matches || !isVisible || !isTabActive) {
        animId = null;
        return;
      }
      drawFrame((now - startTime) * 0.001);
      animId = requestAnimationFrame(render);
    };

    const syncLoop = () => {
      if (reducedMotionQuery.matches) {
        stopLoop();
        drawFrame(0);
        return;
      }
      if (isVisible && isTabActive && animId === null) {
        animId = requestAnimationFrame(render);
      } else if ((!isVisible || !isTabActive) && animId !== null) {
        stopLoop();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries.some((entry) => entry.isIntersecting);
        syncLoop();
      },
      { threshold: 0.01 },
    );
    observer.observe(canvas);

    const onVisibilityChange = () => {
      isTabActive = document.visibilityState === 'visible';
      syncLoop();
    };
    const onReducedMotionChange = () => syncLoop();

    document.addEventListener('visibilitychange', onVisibilityChange);
    reducedMotionQuery.addEventListener('change', onReducedMotionChange);
    window.addEventListener('resize', resize, { passive: true });
    resize();
    syncLoop();

    return () => {
      stopLoop();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
      window.removeEventListener('resize', resize);
      if (gl && program) gl.deleteProgram(program);
    };
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden flex items-center justify-center" aria-hidden="true">
      <canvas
        ref={canvasRef}
        className="w-full h-full opacity-80 mix-blend-screen transition-opacity duration-1000"
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(236,182,19,0.12),transparent_65%)]" />
    </div>
  );
}

