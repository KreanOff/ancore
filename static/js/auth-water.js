import { fragmentSource, ground, vertexSource } from '../vendor/hallmark-refract/shader.js?v=20261129-original';

(function () {
    const frameInterval = 1000 / 30 - 1;
    let mountedWater;

    function compileShader(gl, type, source) {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
        gl.deleteShader(shader);
        return null;
    }

    function createRenderer(canvas) {
        let gl;
        try {
            gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
        } catch {
            return null;
        }
        if (!gl) return null;

        const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
        const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
        const program = gl.createProgram();
        if (program && vertex && fragment) {
            gl.attachShader(program, vertex);
            gl.attachShader(program, fragment);
            gl.linkProgram(program);
        }
        gl.deleteShader(vertex);
        gl.deleteShader(fragment);
        if (!program || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.deleteProgram(program);
            return null;
        }

        const triangle = gl.createBuffer();
        if (!triangle) {
            gl.deleteProgram(program);
            return null;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.useProgram(program);
        const position = gl.getAttribLocation(program, 'p');
        gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
        const uniforms = Object.fromEntries([
            'uShade', 'uDeep', 'uLight', 'uGrout', 'uStrength', 'uTile', 'uCell', 'uSplit',
            'uMode', 'uRes', 'uDpr', 'uTime', 'uClock', 'uRip',
        ].map((name) => [name, gl.getUniformLocation(program, name)]));

        gl.uniform3fv(uniforms.uShade, ground.shade);
        gl.uniform3fv(uniforms.uDeep, ground.deep);
        gl.uniform3fv(uniforms.uLight, ground.light);
        gl.uniform3fv(uniforms.uGrout, ground.grout);
        gl.uniform1f(uniforms.uStrength, ground.strength);
        gl.uniform1f(uniforms.uTile, ground.tile);
        gl.uniform1f(uniforms.uCell, ground.cell);
        gl.uniform1f(uniforms.uSplit, ground.split);
        gl.uniform1f(uniforms.uMode, 0);

        return {
            resize(width, height) {
                const ratio = Math.min(window.devicePixelRatio || 1, 1.25, Math.sqrt(520000 / (width * height)));
                canvas.width = Math.max(1, Math.round(width * ratio));
                canvas.height = Math.max(1, Math.round(height * ratio));
                gl.viewport(0, 0, canvas.width, canvas.height);
                gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
                gl.uniform1f(uniforms.uDpr, ratio);
            },
            draw(phase, now, ripples) {
                gl.uniform1f(uniforms.uTime, phase);
                gl.uniform1f(uniforms.uClock, now / 1000);
                gl.uniform3fv(uniforms.uRip, ripples);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            },
            release() {
                gl.deleteBuffer(triangle);
                gl.deleteProgram(program);
            },
        };
    }

    function mount(canvas) {
        const listeners = new AbortController();
        const options = { signal: listeners.signal };
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const stage = canvas.closest('.auth-stage');
        const rippleCount = 4;
        const ripples = new Float32Array(rippleCount * 3);
        let nextRipple = 0;
        let lastRipple = -Infinity;
        let renderer;
        let available = true;
        let visible = !('IntersectionObserver' in window);
        let needsResize = true;
        let frame = 0;
        let lastFrame = 0;
        let phase = ground.phase;

        function sync() {
            if (available && visible && !document.hidden && !motion.matches && canvas.isConnected) {
                if (!frame) frame = requestAnimationFrame(render);
            } else {
                cancelAnimationFrame(frame);
                frame = 0;
                lastFrame = 0;
            }
            if (motion.matches || !available) canvas.removeAttribute('data-auth-water-ready');
        }

        function render(now) {
            frame = 0;
            if (!canvas.isConnected) return;
            if (!lastFrame || now - lastFrame >= frameInterval) {
                renderer ||= createRenderer(canvas);
                if (!renderer) {
                    available = false;
                    sync();
                    return;
                }
                if (needsResize) {
                    const { width, height } = canvas.getBoundingClientRect();
                    if (!width || !height) return;
                    renderer.resize(width, height);
                    needsResize = false;
                }
                if (lastFrame) phase += (now - lastFrame) * ground.speed / 1000;
                renderer.draw(phase, now, ripples);
                if (!lastFrame) canvas.setAttribute('data-auth-water-ready', '');
                lastFrame = now;
            }
            sync();
        }

        const onResize = () => {
            needsResize = true;
            sync();
        };
        const resizeObserver = 'ResizeObserver' in window ? new ResizeObserver(onResize) : null;
        const intersectionObserver = 'IntersectionObserver' in window
            ? new IntersectionObserver(([entry]) => {
                visible = entry.isIntersecting;
                sync();
            })
            : null;

        function addRipple(event) {
            if (motion.matches || !available || !visible || document.hidden) return;
            if (event.target instanceof Element && event.target.closest('.auth-form-panel, .auth-topbar, .auth-intro')) return;
            const now = performance.now();
            if (event.type === 'pointermove' && now - lastRipple < 520) return;
            const bounds = canvas.getBoundingClientRect();
            const x = event.clientX - bounds.left;
            const y = bounds.bottom - event.clientY;
            if (x < 0 || y < 0 || x > bounds.width || y > bounds.height) return;
            lastRipple = now;
            const index = (nextRipple++ % rippleCount) * 3;
            ripples.set([x, y, now / 1000], index);
        }

        stage?.addEventListener('pointermove', addRipple, { ...options, passive: true });
        stage?.addEventListener('pointerdown', addRipple, { ...options, passive: true });
        canvas.addEventListener('webglcontextlost', (event) => {
            event.preventDefault();
            available = false;
            renderer = null;
            sync();
        }, options);
        canvas.addEventListener('webglcontextrestored', () => {
            available = true;
            onResize();
        }, options);
        motion.addEventListener('change', sync, options);
        document.addEventListener('visibilitychange', sync, options);
        if (!resizeObserver) window.addEventListener('resize', onResize, options);
        resizeObserver?.observe(canvas);
        intersectionObserver?.observe(canvas);
        sync();

        return {
            canvas,
            release() {
                listeners.abort();
                resizeObserver?.disconnect();
                intersectionObserver?.disconnect();
                cancelAnimationFrame(frame);
                renderer?.release();
            },
        };
    }

    function initialize() {
        const canvas = document.querySelector('canvas[data-auth-water]');
        if (canvas === mountedWater?.canvas) return;
        mountedWater?.release();
        mountedWater = canvas ? mount(canvas) : null;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize, { once: true });
    } else {
        initialize();
    }
    document.addEventListener('ancore:content-loaded', initialize);
})();
