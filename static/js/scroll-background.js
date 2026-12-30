/* Multi-layer scroll parallax backdrop and foreground scroll indicators.
   One continuous backdrop covers the whole page with four depth layers (far,
   mid, near, foreground overlay) that translate at their own rate across the
   full scroll. Shared source parts are mounted once per section band inside
   each layer, with each band clipped to its section rect in the viewport and
   carrying that section's accent. The clip edges track the solid separator
   blocks synchronously on scroll, so accent colour changes at the section
   boundary while the same mechanisms continue across it. Running parts turn
   with scroll progress, idle parts stay locked, and no content is hidden or
   revealed on scroll. */
(function () {
    var root = document.documentElement;
    var bg = document.getElementById('scroll-bg');
    if (!bg) return;

    var foreRoot = document.getElementById('scroll-fore');
    if (!foreRoot) {
        foreRoot = document.createElement('div');
        foreRoot.className = 'scroll-fore';
        foreRoot.id = 'scroll-fore';
        foreRoot.setAttribute('aria-hidden', 'true');
        document.body.appendChild(foreRoot);
    }

    var sections = Array.prototype.slice.call(document.querySelectorAll('.scroll-section'));
    sections.forEach(function (section, idx) {
        section._sceneId = section.dataset.scene || section.id || ('section-' + (idx + 1));
        section._sceneIndex = section.dataset.sceneIndex || String(idx + 1).padStart(2, '0');
        section._sceneLabel = section.dataset.sceneLabel || section._sceneId;
    });
    var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var reduced = motionQuery ? motionQuery.matches : false;
    var hidden = false;
    var resizeRaf = 0;
    var viewportWidth = 0;
    var viewportHeight = 0;
    var docHeight = 0;
    var maxScroll = 0;
    var layerHeight = 0;
    var activeSection = null;
    var bar = document.querySelector('.scroll-progress__bar');
    var railDot = document.querySelector('.scroll-rail__dot');
    var glowSourceA = bg.querySelector('.scroll-bg__glow--a');
    var glowSourceB = bg.querySelector('.scroll-bg__glow--b');
    var glowA = [];
    var glowB = [];
    var glowBands = [];
    var sceneBands = [];
    var sourceDefs = null;
    var partsByLayer = { far: [], mid: [], near: [], fore: [] };
    var extrasByLayer = { far: [], mid: [], near: [], fore: [] };
    var partSeq = 0;

    function mountLayer(host, name) {
        var el = document.getElementById('machine-' + name);
        if (!el) {
            el = document.createElement('div');
            el.id = 'machine-' + name;
            el.className = 'machine-layer machine-layer--' + name;
            el.dataset.parallax = name;
            host.appendChild(el);
        }
        return el;
    }

    /* Travel in viewport-heights over a full scroll. Each layer moves by its
       own rate so layers slide relative to one another. */
    var LAYERS = [
        { name: 'far', travel: 14, el: mountLayer(bg, 'far') },
        { name: 'mid', travel: 34, el: mountLayer(bg, 'mid') },
        { name: 'near', travel: 62, el: mountLayer(bg, 'near') },
        { name: 'fore', travel: 100, el: mountLayer(foreRoot, 'fore') }
    ];
    var layerTranslate = { far: 0, mid: 0, near: 0, fore: 0 };

    function clamp(value) {
        return value < 0 ? 0 : (value > 1 ? 1 : value);
    }

    function currentScrollY() {
        return window.scrollY || window.pageYOffset || 0;
    }

    function progressFor(y) {
        if (maxScroll <= 0) return 0;
        return clamp(y / maxScroll);
    }

    /* ---------------------------------------------------------------------
       SVG helpers. Every mechanism is inline SVG inside a positioned part on
       one parallax layer. No external assets are loaded.
       --------------------------------------------------------------------- */
    var SVG_NS = 'http://www.w3.org/2000/svg';
    var machineUpdates = [];
    var parts = [];
    var currentPart = null;

    function addUpdate(fn) {
        machineUpdates.push({ part: currentPart, fn: fn });
    }

    function svgNode(name, attrs) {
        var node = document.createElementNS(SVG_NS, name);
        if (attrs) {
            Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
        }
        return node;
    }

    function addPart(layer, cfg) {
        if (!layer) return null;
        var layerName = layer.dataset.parallax || '';
        var srcId = 'machine-src-' + (++partSeq);
        var src = svgNode('g', { id: srcId });
        if (sourceDefs) sourceDefs.appendChild(src);
        var part = {
            layerName: layerName,
            srcId: srcId,
            src: src,
            className: 'machine-part machine-part--' + cfg.name + (cfg.cls ? ' ' + cfg.cls : ''),
            mechanism: cfg.mechanism || '',
            running: cfg.running ? 'true' : 'false',
            viewBox: cfg.viewBox,
            style: { top: cfg.top, left: cfg.left, right: cfg.right, width: cfg.width },
            _top: 0,
            _height: 0,
            _measured: false,
            _measureEl: null
        };
        parts.push(part);
        if (partsByLayer[layerName]) partsByLayer[layerName].push(part);
        currentPart = part;
        return src;
    }

    function gearPath(teeth, pitchRadius, toothDepth) {
        var rootR = pitchRadius - toothDepth * 0.5;
        var tipR = pitchRadius + toothDepth * 0.5;
        var step = Math.PI * 2 / teeth;
        var points = [];
        for (var i = 0; i < teeth; i++) {
            var a = i * step;
            points.push(
                [Math.cos(a) * rootR, Math.sin(a) * rootR],
                [Math.cos(a + step * 0.18) * tipR, Math.sin(a + step * 0.18) * tipR],
                [Math.cos(a + step * 0.34) * tipR, Math.sin(a + step * 0.34) * tipR],
                [Math.cos(a + step * 0.52) * rootR, Math.sin(a + step * 0.52) * rootR]
            );
        }
        return 'M' + points.map(function (pt) {
            return pt[0].toFixed(2) + ' ' + pt[1].toFixed(2);
        }).join('L') + 'Z';
    }

    function gearShape(svg, options) {
        var wrap = svgNode('g', { transform: 'translate(' + options.cx + ' ' + options.cy + ')' });
        var rotor = svgNode('g', { class: 'machine-rotor' });
        var rimR = options.pitch * 0.56;
        var hubR = Math.max(6, options.pitch * 0.17);
        rotor.appendChild(svgNode('path', {
            d: gearPath(options.teeth, options.pitch, options.depth),
            class: 'm-body m-line'
        }));
        rotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: rimR.toFixed(2), class: 'm-line' }));
        if (options.pitch > 45) {
            rotor.appendChild(svgNode('circle', {
                cx: 0, cy: 0, r: (options.pitch * 0.82).toFixed(2), class: 'm-line m-dash'
            }));
        }
        rotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: hubR.toFixed(2), class: 'm-line' }));
        rotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: (hubR * 0.35).toFixed(2), class: 'm-fill' }));
        var spokes = options.spokes || 6;
        for (var i = 0; i < spokes; i++) {
            var angle = (i / spokes) * Math.PI * 2 + (options.spokePhase || 0);
            rotor.appendChild(svgNode('line', {
                x1: (Math.cos(angle) * hubR).toFixed(2),
                y1: (Math.sin(angle) * hubR).toFixed(2),
                x2: (Math.cos(angle) * rimR).toFixed(2),
                y2: (Math.sin(angle) * rimR).toFixed(2),
                class: 'm-line'
            }));
        }
        wrap.appendChild(rotor);
        svg.appendChild(wrap);
        return rotor;
    }

    function spin(rotor, label, turns, direction, phaseDeg) {
        rotor.dataset.spin = label;
        addUpdate(function (p) {
            var deg = (phaseDeg || 0) + p * turns * 360 * (direction || 1);
            rotor.setAttribute('transform', 'rotate(' + deg.toFixed(3) + ')');
        });
    }

    function gearCluster(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var spinCount = 0;
        (cfg.gears || []).forEach(function (g) {
            var rotor = gearShape(svg, g);
            if (g.spin) {
                spin(rotor, g.spin, g.turns || 1, g.direction || 1, g.spinPhase || 0);
                spinCount++;
            }
        });
        if (cfg.extra) cfg.extra(svg);
        if (cfg.axis && cfg.gears && cfg.gears.length) {
            cfg.gears.forEach(function (g) {
                svg.appendChild(svgNode('line', { x1: g.cx - g.pitch * 1.25, y1: g.cy, x2: g.cx + g.pitch * 1.25, y2: g.cy, class: 'm-line m-dash m-fine' }));
                svg.appendChild(svgNode('line', { x1: g.cx, y1: g.cy - g.pitch * 1.25, x2: g.cx, y2: g.cy + g.pitch * 1.25, class: 'm-line m-dash m-fine' }));
            });
        }
        svg.dataset.rotors = String(spinCount);
    }

    /* Eccentric cam with roller follower, pushrod and compressing spring. */
    function buildCamPart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var camX = 110;
        var camY = 225;
        var lift = 13;
        var camR = 42;
        var turns = cfg.turns || 1.6;
        var phase = cfg.phase || 0;

        svg.appendChild(svgNode('line', { x1: 72, y1: 30, x2: 148, y2: 30, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 88, y1: 30, x2: 88, y2: 48, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 132, y1: 30, x2: 132, y2: 48, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 92, y1: 46, x2: 128, y2: 46, class: 'm-line' }));
        svg.appendChild(svgNode('path', { d: 'M84 84H96V92H84Z', class: 'm-line' }));
        svg.appendChild(svgNode('path', { d: 'M124 84H136V92H124Z', class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 84, y1: 78, x2: 84, y2: 98, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 136, y1: 78, x2: 136, y2: 98, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: camX, y1: 16, x2: camX, y2: 264, class: 'm-line m-dash m-fine' }));

        var camWrap = svgNode('g', { transform: 'translate(' + camX + ' ' + camY + ')' });
        var camRotor = svgNode('g', { class: 'machine-rotor' });
        camRotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: 34, class: 'm-body' }));
        camRotor.appendChild(svgNode('circle', { cx: lift, cy: 0, r: camR, class: 'm-body m-line' }));
        camRotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: 34, class: 'm-line' }));
        camRotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: 7, class: 'm-body m-line' }));
        camRotor.appendChild(svgNode('circle', { cx: lift, cy: 0, r: 4, class: 'm-fill' }));
        camRotor.appendChild(svgNode('line', { x1: 0, y1: 0, x2: lift + camR * 0.55, y2: 0, class: 'm-line' }));
        camWrap.appendChild(camRotor);
        svg.appendChild(camWrap);
        if (cfg.running) spin(camRotor, cfg.name + '-cam', turns, 1, phase * 60);

        var rollerBaseY = camY - camR - 9;
        var follower = svgNode('g', { class: 'machine-follower' });
        follower.appendChild(svgNode('circle', { cx: camX, cy: rollerBaseY, r: 9, class: 'm-body m-line' }));
        follower.appendChild(svgNode('circle', { cx: camX, cy: rollerBaseY, r: 2.5, class: 'm-fill' }));
        follower.appendChild(svgNode('line', { x1: camX, y1: rollerBaseY - 9, x2: camX, y2: 48, class: 'm-line' }));
        follower.appendChild(svgNode('line', { x1: 88, y1: 132, x2: 132, y2: 132, class: 'm-line' }));
        svg.appendChild(follower);
        var spring = svgNode('path', { d: '', class: 'm-line machine-spring' });
        svg.appendChild(spring);

        function springPath(topY, bottomY) {
            var coils = 6;
            var amp = 8;
            var count = coils * 2;
            var d = 'M' + camX + ' ' + topY.toFixed(2);
            for (var i = 1; i < count; i++) {
                var y = topY + (bottomY - topY) * (i / count);
                var x = camX + (i % 2 ? amp : -amp);
                d += 'L' + x.toFixed(2) + ' ' + y.toFixed(2);
            }
            d += 'L' + camX + ' ' + bottomY.toFixed(2);
            return d;
        }

        if (cfg.running) {
            addUpdate(function (p) {
                var theta = (p * turns + phase) * Math.PI * 2;
                var dy = lift * Math.sin(theta);
                follower.setAttribute('transform', 'translate(0 ' + dy.toFixed(2) + ')');
                spring.setAttribute('d', springPath(48, 132 + dy));
            });
        } else {
            spring.setAttribute('d', springPath(48, 132));
        }
    }

    /* Slider-crank piston with connecting rod and fixed cylinder. */
    function buildPistonPart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var cx = 120;
        var cy = 215;
        var crankR = 30;
        var rodL = 105;
        var turns = cfg.turns || 2;
        var phase = cfg.phase || 0;

        svg.appendChild(svgNode('line', { x1: 98, y1: 22, x2: 142, y2: 22, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 98, y1: 22, x2: 98, y2: 170, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 142, y1: 22, x2: 142, y2: 170, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 112, y1: 22, x2: 112, y2: 34, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 128, y1: 22, x2: 128, y2: 34, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: cx, y1: 12, x2: cx, y2: 260, class: 'm-line m-dash m-fine' }));

        var crankWrap = svgNode('g', { transform: 'translate(' + cx + ' ' + cy + ')' });
        var crankRotor = svgNode('g', { class: 'machine-rotor' });
        crankRotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: 42, class: 'm-body m-line' }));
        crankRotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: 9, class: 'm-body m-line' }));
        crankRotor.appendChild(svgNode('line', { x1: 0, y1: 0, x2: 0, y2: -crankR, class: 'm-line' }));
        crankRotor.appendChild(svgNode('line', { x1: -24, y1: 24, x2: 24, y2: -24, class: 'm-line' }));
        crankRotor.appendChild(svgNode('circle', { cx: 0, cy: -crankR, r: 6, class: 'm-body m-line' }));
        crankWrap.appendChild(crankRotor);
        svg.appendChild(crankWrap);
        if (cfg.running) spin(crankRotor, cfg.name + '-crank', turns, 1, phase * 60);
        svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: 3, class: 'm-fill' }));

        var rod = svgNode('line', { x1: cx, y1: cy - crankR, x2: cx, y2: cy - crankR - rodL, class: 'm-line machine-rod' });
        svg.appendChild(rod);
        var piston = svgNode('g', { transform: 'translate(' + cx + ' ' + (cy - crankR - rodL) + ')', class: 'machine-piston' });
        piston.appendChild(svgNode('rect', { x: -18, y: -20, width: 36, height: 40, rx: 3, class: 'm-body m-line' }));
        piston.appendChild(svgNode('line', { x1: -18, y1: -11, x2: 18, y2: -11, class: 'm-line' }));
        piston.appendChild(svgNode('line', { x1: -18, y1: -5, x2: 18, y2: -5, class: 'm-line' }));
        piston.appendChild(svgNode('circle', { cx: 0, cy: 0, r: 4, class: 'm-fill' }));
        svg.appendChild(piston);

        if (cfg.running) {
            addUpdate(function (p) {
                var theta = (p * turns + phase) * Math.PI * 2;
                var px = cx + crankR * Math.sin(theta);
                var crankY = cy - crankR * Math.cos(theta);
                var pistonY = crankY - Math.sqrt(rodL * rodL - Math.pow(crankR * Math.sin(theta), 2));
                rod.setAttribute('x1', px.toFixed(2));
                rod.setAttribute('y1', crankY.toFixed(2));
                rod.setAttribute('x2', cx.toFixed(2));
                rod.setAttribute('y2', pistonY.toFixed(2));
                piston.setAttribute('transform', 'translate(' + cx + ' ' + pistonY.toFixed(2) + ')');
            });
        }
    }

    /* Two-pulley belt drive with travelling dashed belt. */
    function buildBeltPart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var y = 65;
        var x1 = 55;
        var x2 = 195;
        var beltR = 38;
        var pulleyR = 32;
        var turns = cfg.turns || 1.5;
        var phase = cfg.phase || 0;

        svg.appendChild(svgNode('path', {
            d: 'M' + x1 + ' ' + (y - beltR) + 'L' + x2 + ' ' + (y - beltR) +
                'A' + beltR + ' ' + beltR + ' 0 0 1 ' + x2 + ' ' + (y + beltR) +
                'L' + x1 + ' ' + (y + beltR) +
                'A' + beltR + ' ' + beltR + ' 0 0 1 ' + x1 + ' ' + (y - beltR) + 'Z',
            class: 'm-line machine-belt'
        }));
        function pulley(cx) {
            var wrap = svgNode('g', { transform: 'translate(' + cx + ' ' + y + ')' });
            var rotor = svgNode('g', { class: 'machine-rotor' });
            rotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: pulleyR, class: 'm-body m-line' }));
            rotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: 16, class: 'm-line' }));
            rotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: 5, class: 'm-fill' }));
            for (var i = 0; i < 4; i++) {
                var angle = i * Math.PI / 2 + (i % 2 ? 0.35 : 0);
                rotor.appendChild(svgNode('line', {
                    x1: (Math.cos(angle) * 16).toFixed(2),
                    y1: (Math.sin(angle) * 16).toFixed(2),
                    x2: (Math.cos(angle) * pulleyR).toFixed(2),
                    y2: (Math.sin(angle) * pulleyR).toFixed(2),
                    class: 'm-line'
                }));
            }
            wrap.appendChild(rotor);
            svg.appendChild(wrap);
            return rotor;
        }
        var left = pulley(x1);
        var right = pulley(x2);
        if (cfg.running) {
            spin(left, cfg.name + '-pulley-left', turns, 1, phase * 60);
            spin(right, cfg.name + '-pulley-right', turns, 1, phase * 60);
        }
        svg.appendChild(svgNode('line', { x1: x1 - 18, y1: 121, x2: x1 + 18, y2: 121, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: x1, y1: 110, x2: x1, y2: 121, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: x2 - 18, y1: 121, x2: x2 + 18, y2: 121, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: x2, y1: 110, x2: x2, y2: 121, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 8, y1: 65, x2: 242, y2: 65, class: 'm-line m-dash m-fine' }));
        var belt = svg.querySelector('.machine-belt');
        if (belt) {
            belt.setAttribute('stroke-dasharray', '7 5');
            if (cfg.running) {
                addUpdate(function (p) {
                    belt.setAttribute('stroke-dashoffset', (-(p * turns + phase) * 2 * Math.PI * beltR).toFixed(2));
                });
            }
        }
    }

    /* Four-bar linkage: crank, coupler and rocker with fixed ground pivots. */
    function buildLinkagePart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var ax = 62;
        var ay = 178;
        var dx = 190;
        var dy = 160;
        var crankLen = 40;
        var couplerLen = 112;
        var rockerLen = 64;
        var turns = cfg.turns || 1.1;
        var phase = cfg.phase || 0;

        // Ground frame, base hatching and fixed pivots.
        svg.appendChild(svgNode('line', { x1: 30, y1: 206, x2: 214, y2: 206, class: 'm-line' }));
        for (var h = 0; h < 8; h++) {
            var hx = 44 + h * 22;
            svg.appendChild(svgNode('line', { x1: hx, y1: 206, x2: hx - 10, y2: 218, class: 'm-line m-fine' }));
        }
        svg.appendChild(svgNode('path', { d: 'M46 178H78L70 194H54Z', class: 'm-body m-line' }));
        svg.appendChild(svgNode('path', { d: 'M175 160H205L197 176H183Z', class: 'm-body m-line' }));
        svg.appendChild(svgNode('circle', { cx: ax, cy: ay, r: 7, class: 'm-body m-line' }));
        svg.appendChild(svgNode('circle', { cx: dx, cy: dy, r: 7, class: 'm-body m-line' }));
        svg.appendChild(svgNode('circle', { cx: ax, cy: ay, r: 2.5, class: 'm-fill' }));
        svg.appendChild(svgNode('circle', { cx: dx, cy: dy, r: 2.5, class: 'm-fill' }));

        var crank = svgNode('line', { x1: ax, y1: ay, x2: ax + crankLen, y2: ay, class: 'm-line' });
        var coupler = svgNode('line', { x1: ax + crankLen, y1: ay, x2: dx, y2: dy, class: 'm-line' });
        var rocker = svgNode('line', { x1: dx, y1: dy, x2: dx, y2: dy - rockerLen, class: 'm-line' });
        var pinB = svgNode('circle', { cx: ax + crankLen, cy: ay, r: 4.5, class: 'm-body m-line' });
        var pinC = svgNode('circle', { cx: dx, cy: dy - rockerLen, r: 4.5, class: 'm-body m-line' });
        var crankCap = svgNode('circle', { cx: ax + crankLen, cy: ay, r: 2, class: 'm-fill' });
        var couplerCap = svgNode('circle', { cx: dx, cy: dy - rockerLen, r: 2, class: 'm-fill' });
        svg.appendChild(crank);
        svg.appendChild(coupler);
        svg.appendChild(rocker);
        svg.appendChild(pinB);
        svg.appendChild(pinC);
        svg.appendChild(crankCap);
        svg.appendChild(couplerCap);

        function applyLinkage(p) {
            var theta = (p * turns + phase) * Math.PI * 2;
            var bx = ax + crankLen * Math.cos(theta);
            var by = ay + crankLen * Math.sin(theta);
            var vx = dx - bx;
            var vy = dy - by;
            var dist = Math.sqrt(vx * vx + vy * vy) || 1;
            var a = (couplerLen * couplerLen - rockerLen * rockerLen + dist * dist) / (2 * dist);
            var hSq = couplerLen * couplerLen - a * a;
            var h = Math.sqrt(hSq > 0 ? hSq : 0);
            var px = bx + a * vx / dist;
            var py = by + a * vy / dist;
            var cx = px - h * vy / dist;
            var cy = py + h * vx / dist;
            crank.setAttribute('x2', bx.toFixed(2));
            crank.setAttribute('y2', by.toFixed(2));
            coupler.setAttribute('x1', bx.toFixed(2));
            coupler.setAttribute('y1', by.toFixed(2));
            coupler.setAttribute('x2', cx.toFixed(2));
            coupler.setAttribute('y2', cy.toFixed(2));
            rocker.setAttribute('x2', cx.toFixed(2));
            rocker.setAttribute('y2', cy.toFixed(2));
            pinB.setAttribute('cx', bx.toFixed(2));
            pinB.setAttribute('cy', by.toFixed(2));
            pinC.setAttribute('cx', cx.toFixed(2));
            pinC.setAttribute('cy', cy.toFixed(2));
            crankCap.setAttribute('cx', bx.toFixed(2));
            crankCap.setAttribute('cy', by.toFixed(2));
            couplerCap.setAttribute('cx', cx.toFixed(2));
            couplerCap.setAttribute('cy', cy.toFixed(2));
        }
        applyLinkage(0);
        if (cfg.running) addUpdate(applyLinkage);
    }

    /* Block-and-tackle pulley pair with a travelling dashed rope. */
    function buildPulleyPart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var turns = cfg.turns || 1.2;
        var phase = cfg.phase || 0;

        svg.appendChild(svgNode('line', { x1: 34, y1: 16, x2: 166, y2: 16, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 44, y1: 16, x2: 44, y2: 30, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 156, y1: 16, x2: 156, y2: 30, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 72, y1: 36, x2: 128, y2: 36, class: 'm-line' }));

        function sheave(cx, cy, r) {
            var wrap = svgNode('g', { transform: 'translate(' + cx + ' ' + cy + ')' });
            var rotor = svgNode('g', { class: 'machine-rotor' });
            rotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: r, class: 'm-body m-line' }));
            rotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: r * 0.56, class: 'm-line' }));
            rotor.appendChild(svgNode('circle', { cx: 0, cy: 0, r: r * 0.2, class: 'm-line' }));
            for (var i = 0; i < 6; i++) {
                var a = i * Math.PI / 3;
                rotor.appendChild(svgNode('line', {
                    x1: (Math.cos(a) * r * 0.56).toFixed(2),
                    y1: (Math.sin(a) * r * 0.56).toFixed(2),
                    x2: (Math.cos(a) * r).toFixed(2),
                    y2: (Math.sin(a) * r).toFixed(2),
                    class: 'm-line'
                }));
            }
            wrap.appendChild(rotor);
            svg.appendChild(wrap);
            return rotor;
        }
        var left = sheave(62, 62, 26);
        var right = sheave(138, 62, 26);
        if (cfg.running) {
            spin(left, cfg.name + '-sheave-left', turns, 1, phase * 60);
            spin(right, cfg.name + '-sheave-right', turns, 1, phase * 60);
        }

        // Lower moving block with hook.
        svg.appendChild(svgNode('circle', { cx: 100, cy: 168, r: 22, class: 'm-body m-line' }));
        svg.appendChild(svgNode('circle', { cx: 100, cy: 168, r: 11, class: 'm-line' }));
        svg.appendChild(svgNode('circle', { cx: 100, cy: 168, r: 4, class: 'm-fill' }));
        svg.appendChild(svgNode('path', { d: 'M88 188H112V202H88Z', class: 'm-body m-line' }));
        svg.appendChild(svgNode('path', { d: 'M100 202V214C100 224 86 226 84 214', class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 100, y1: 10, x2: 100, y2: 176, class: 'm-line m-dash m-fine' }));

        var rope = svgNode('path', {
            d: 'M62 28V36C36 40 36 84 62 88V146C86 140 86 190 100 190C114 190 114 140 138 146V88C164 84 164 40 138 36V28',
            class: 'm-line machine-rope'
        });
        rope.setAttribute('stroke-dasharray', '6 5');
        svg.appendChild(rope);
        if (cfg.running) {
            addUpdate(function (p) {
                rope.setAttribute('stroke-dashoffset', (-(p * turns + phase) * 140).toFixed(2));
            });
        }
    }

    /* Static coil spring drawing with seats and centerline. */
    function buildSpringPart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var cx = 60;
        var topY = 26;
        var bottomY = 214;
        svg.appendChild(svgNode('line', { x1: 28, y1: topY, x2: 92, y2: topY, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 28, y1: bottomY, x2: 92, y2: bottomY, class: 'm-line' }));
        svg.appendChild(svgNode('line', { x1: 28, y1: topY, x2: 28, y2: bottomY, class: 'm-line m-dash m-fine' }));
        svg.appendChild(svgNode('line', { x1: 92, y1: topY, x2: 92, y2: bottomY, class: 'm-line m-dash m-fine' }));
        var coils = cfg.coils || 8;
        var amp = 22;
        var d = 'M' + cx + ' ' + (topY + 6);
        for (var i = 1; i < coils * 2; i++) {
            var y = topY + 6 + (bottomY - topY - 12) * (i / (coils * 2));
            var x = cx + (i % 2 ? amp : -amp);
            d += 'L' + x + ' ' + y.toFixed(2);
        }
        d += 'L' + cx + ' ' + (bottomY - 6);
        svg.appendChild(svgNode('path', { d: d, class: 'm-line' }));
        svg.appendChild(svgNode('path', { d: 'M28 ' + topY + 'L20 ' + (topY + 8) + 'M28 ' + topY + 'L36 ' + (topY + 8), class: 'm-line m-fine' }));
        svg.appendChild(svgNode('path', { d: 'M92 ' + bottomY + 'L84 ' + (bottomY - 8) + 'M92 ' + bottomY + 'L100 ' + (bottomY - 8), class: 'm-line m-fine' }));
    }

    /* Drafting marks, schematics and bearing details, all static. */
    function buildDraftingPart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var variant = cfg.variant || 'crosshair';
        var i;
        if (variant === 'dimension') {
            svg.appendChild(svgNode('line', { x1: 24, y1: 18, x2: 24, y2: 102, class: 'm-line m-fine' }));
            svg.appendChild(svgNode('line', { x1: 176, y1: 18, x2: 176, y2: 102, class: 'm-line m-fine' }));
            svg.appendChild(svgNode('line', { x1: 24, y1: 60, x2: 176, y2: 60, class: 'm-line' }));
            svg.appendChild(svgNode('path', { d: 'M24 60L38 53V67ZM176 60L162 53V67Z', class: 'm-body m-line' }));
            svg.appendChild(svgNode('line', { x1: 100, y1: 48, x2: 100, y2: 72, class: 'm-line m-fine' }));
            svg.appendChild(svgNode('line', { x1: 24, y1: 84, x2: 176, y2: 84, class: 'm-line m-dash m-fine' }));
            svg.appendChild(svgNode('circle', { cx: 100, cy: 102, r: 14, class: 'm-line' }));
            svg.appendChild(svgNode('line', { x1: 86, y1: 102, x2: 114, y2: 102, class: 'm-line m-dash m-fine' }));
        } else if (variant === 'hatch') {
            svg.appendChild(svgNode('rect', { x: 26, y: 22, width: 148, height: 96, class: 'm-body m-line' }));
            for (i = 0; i < 14; i++) {
                var x0 = 34 + i * 14;
                var yTop = 30 + Math.max(0, x0 - 130) * 0.5;
                var len = Math.min(82, 148 - (x0 - 34));
                svg.appendChild(svgNode('line', {
                    x1: x0, y1: yTop, x2: x0 + len * 0.55, y2: yTop + len * 0.55, class: 'm-line m-fine'
                }));
            }
            svg.appendChild(svgNode('circle', { cx: 42, cy: 38, r: 5, class: 'm-line' }));
            svg.appendChild(svgNode('circle', { cx: 158, cy: 38, r: 5, class: 'm-line' }));
            svg.appendChild(svgNode('circle', { cx: 42, cy: 102, r: 5, class: 'm-line' }));
            svg.appendChild(svgNode('circle', { cx: 158, cy: 102, r: 5, class: 'm-line' }));
            svg.appendChild(svgNode('line', { x1: 20, y1: 70, x2: 180, y2: 70, class: 'm-line m-dash m-fine' }));
            svg.appendChild(svgNode('line', { x1: 100, y1: 14, x2: 100, y2: 126, class: 'm-line m-dash m-fine' }));
        } else if (variant === 'bearing') {
            svg.appendChild(svgNode('rect', { x: 24, y: 22, width: 132, height: 96, rx: 4, class: 'm-body m-line' }));
            svg.appendChild(svgNode('circle', { cx: 90, cy: 70, r: 34, class: 'm-body m-line' }));
            svg.appendChild(svgNode('circle', { cx: 90, cy: 70, r: 24, class: 'm-line' }));
            svg.appendChild(svgNode('circle', { cx: 90, cy: 70, r: 10, class: 'm-line' }));
            for (i = 0; i < 8; i++) {
                var a = i * Math.PI / 4;
                svg.appendChild(svgNode('circle', {
                    cx: (90 + Math.cos(a) * 29).toFixed(2),
                    cy: (70 + Math.sin(a) * 29).toFixed(2),
                    r: 3.6, class: 'm-body m-line'
                }));
            }
            svg.appendChild(svgNode('circle', { cx: 36, cy: 34, r: 3.5, class: 'm-body m-line' }));
            svg.appendChild(svgNode('circle', { cx: 144, cy: 34, r: 3.5, class: 'm-body m-line' }));
            svg.appendChild(svgNode('circle', { cx: 36, cy: 106, r: 3.5, class: 'm-body m-line' }));
            svg.appendChild(svgNode('circle', { cx: 144, cy: 106, r: 3.5, class: 'm-body m-line' }));
            svg.appendChild(svgNode('line', { x1: 14, y1: 70, x2: 166, y2: 70, class: 'm-line m-dash m-fine' }));
            svg.appendChild(svgNode('line', { x1: 90, y1: 10, x2: 90, y2: 130, class: 'm-line m-dash m-fine' }));
        } else if (variant === 'schematic') {
            svg.appendChild(svgNode('rect', { x: 22, y: 40, width: 46, height: 64, class: 'm-body m-line' }));
            svg.appendChild(svgNode('line', { x1: 22, y1: 56, x2: 68, y2: 56, class: 'm-line' }));
            svg.appendChild(svgNode('circle', { cx: 96, cy: 72, r: 20, class: 'm-body m-line' }));
            svg.appendChild(svgNode('path', { d: 'M96 52V36M96 92V108', class: 'm-line' }));
            svg.appendChild(svgNode('path', { d: 'M74 72H58M118 72H150', class: 'm-line m-dash' }));
            svg.appendChild(svgNode('circle', { cx: 96, cy: 72, r: 3, class: 'm-fill' }));
            svg.appendChild(svgNode('circle', { cx: 150, cy: 72, r: 4, class: 'm-fill' }));
            for (i = 0; i < 6; i++) {
                svg.appendChild(svgNode('line', {
                    x1: 150, y1: 40 + i * 12, x2: 170, y2: 46 + i * 12, class: 'm-line m-fine'
                }));
            }
            svg.appendChild(svgNode('path', { d: 'M96 108L88 120H104L96 132', class: 'm-line' }));
        } else {
            svg.appendChild(svgNode('circle', { cx: 80, cy: 80, r: 50, class: 'm-line' }));
            svg.appendChild(svgNode('circle', { cx: 80, cy: 80, r: 26, class: 'm-line m-dash' }));
            svg.appendChild(svgNode('line', { x1: 12, y1: 80, x2: 148, y2: 80, class: 'm-line m-dash m-fine' }));
            svg.appendChild(svgNode('line', { x1: 80, y1: 12, x2: 80, y2: 148, class: 'm-line m-dash m-fine' }));
            svg.appendChild(svgNode('path', { d: 'M22 34V22H34M126 22H138V34M138 126V138H126M34 138H22V126', class: 'm-line' }));
            svg.appendChild(svgNode('line', { x1: 80, y1: 30, x2: 80, y2: 44, class: 'm-line' }));
            svg.appendChild(svgNode('line', { x1: 80, y1: 116, x2: 80, y2: 130, class: 'm-line' }));
            svg.appendChild(svgNode('line', { x1: 30, y1: 80, x2: 44, y2: 80, class: 'm-line' }));
            svg.appendChild(svgNode('line', { x1: 116, y1: 80, x2: 130, y2: 80, class: 'm-line' }));
            svg.appendChild(svgNode('circle', { cx: 80, cy: 80, r: 2.5, class: 'm-fill' }));
        }
    }

    function buildRuler(layer, side) {
        if (!layer) return;
        var layerName = layer.dataset.parallax || '';
        var extra = {
            kind: 'ruler',
            layerName: layerName,
            className: 'fore-ruler fore-ruler--' + side,
            mechanism: 'drafting-ruler'
        };
        extrasByLayer[layerName].push(extra);
    }

    /* ---------------------------------------------------------------------
       Scene layout. Elements run from just above the viewport to roughly
       200vh so every layer stays populated across the full page scroll.
       Farther layers carry smaller, fainter parts; nearer layers carry
       larger, stronger parts.
       --------------------------------------------------------------------- */
    var far = LAYERS[0].el;
    var mid = LAYERS[1].el;
    var near = LAYERS[2].el;
    var fore = LAYERS[3].el;

    function buildFar() {
        if (!far) return;
        gearCluster(far, {
            name: 'far-gear-a', mechanism: 'far-gear', running: true,
            viewBox: '0 0 220 220', top: '6vh', left: '-1.5vw', width: 'clamp(72px, 9vw, 118px)',
            gears: [{ cx: 110, cy: 110, teeth: 18, pitch: 78, depth: 11, spokes: 6, spin: 'far-gear-a', turns: 0.55 }]
        });
        gearCluster(far, {
            name: 'idle-pair', cls: 'machine-part--hide-mobile', mechanism: 'idle-gear-pair', running: false,
            viewBox: '0 0 280 220', top: '14vh', right: '1vw', width: 'clamp(120px, 15vw, 190px)',
            gears: [
                { cx: 185, cy: 135, teeth: 18, pitch: 66, depth: 10, spokes: 6, spokePhase: 0.1 },
                { cx: 87, cy: 89, teeth: 12, pitch: 42, depth: 9, spokes: 4, spokePhase: 0.3 }
            ],
            extra: function (svg) {
                svg.appendChild(svgNode('line', { x1: 263, y1: 196, x2: 238, y2: 169, class: 'm-line machine-pawl' }));
                svg.appendChild(svgNode('path', { d: 'M235 166L247 160L242 176Z', class: 'm-body m-line machine-pawl' }));
                svg.appendChild(svgNode('circle', { cx: 264, cy: 197, r: 4, class: 'm-fill machine-pawl' }));
                svg.appendChild(svgNode('line', { x1: 264, y1: 197, x2: 276, y2: 208, class: 'm-line machine-pawl' }));
                svg.appendChild(svgNode('path', { d: 'M252 190H274V214H252', class: 'm-line machine-pawl' }));
                svg.appendChild(svgNode('circle', { cx: 185, cy: 135, r: 3, class: 'm-fill' }));
            }
        });
        buildDraftingPart(far, {
            name: 'far-crosshair-a', mechanism: 'drafting-crosshair', running: false,
            viewBox: '0 0 160 160', top: '23vh', left: '7vw', width: 'clamp(68px, 8vw, 108px)',
            variant: 'crosshair', cls: 'machine-part--hide-mobile'
        });
        buildDraftingPart(far, {
            name: 'far-dimension-a', mechanism: 'drafting-dimension', running: false,
            viewBox: '0 0 200 120', top: '31vh', right: '5vw', width: 'clamp(82px, 9vw, 122px)',
            variant: 'dimension'
        });
        gearCluster(far, {
            name: 'far-gear-b', mechanism: 'idle-gear', running: false,
            viewBox: '0 0 220 220', top: '39vh', left: '-1vw', width: 'clamp(78px, 10vw, 128px)',
            gears: [{ cx: 110, cy: 110, teeth: 22, pitch: 76, depth: 12, spokes: 7, spokePhase: 0.1 }]
        });
        buildSpringPart(far, {
            name: 'far-spring-a', cls: 'machine-part--hide-mobile', mechanism: 'spring', running: false,
            viewBox: '0 0 120 240', top: '47vh', right: '2vw', width: 'clamp(56px, 6vw, 88px)', coils: 8
        });
        gearCluster(far, {
            name: 'far-gear-c', mechanism: 'idle-gear', running: false,
            viewBox: '0 0 220 220', top: '55vh', left: '3vw', width: 'clamp(68px, 8vw, 105px)',
            gears: [{ cx: 110, cy: 110, teeth: 14, pitch: 76, depth: 11, spokes: 5, spokePhase: 0.35 }]
        });
        buildDraftingPart(far, {
            name: 'far-schematic-a', cls: 'machine-part--hide-mobile', mechanism: 'schematic', running: false,
            viewBox: '0 0 190 150', top: '63vh', right: '7vw', width: 'clamp(80px, 9vw, 120px)',
            variant: 'schematic'
        });
        gearCluster(far, {
            name: 'far-gear-d', mechanism: 'far-gear', running: true,
            viewBox: '0 0 220 220', top: '73vh', left: '-2vw', width: 'clamp(86px, 11vw, 140px)',
            gears: [{ cx: 110, cy: 110, teeth: 20, pitch: 78, depth: 12, spokes: 6, spin: 'far-gear-d', turns: -0.45 }]
        });
        buildDraftingPart(far, {
            name: 'far-hatch-a', cls: 'machine-part--hide-mobile', mechanism: 'drafting-hatch', running: false,
            viewBox: '0 0 200 140', top: '82vh', right: '4vw', width: 'clamp(82px, 9vw, 118px)',
            variant: 'hatch'
        });
        gearCluster(far, {
            name: 'far-gear-e', cls: 'machine-part--hide-mobile', mechanism: 'idle-gear', running: false,
            viewBox: '0 0 220 220', top: '92vh', right: '-1vw', width: 'clamp(80px, 10vw, 130px)',
            gears: [{ cx: 110, cy: 110, teeth: 18, pitch: 76, depth: 11, spokes: 6, spokePhase: 0.2 }]
        });
        buildSpringPart(far, {
            name: 'far-spring-b', cls: 'machine-part--hide-mobile', mechanism: 'spring', running: false,
            viewBox: '0 0 120 240', top: '103vh', left: '6vw', width: 'clamp(52px, 6vw, 82px)', coils: 7
        });
        gearCluster(far, {
            name: 'far-gear-f', mechanism: 'idle-gear', running: false,
            viewBox: '0 0 220 220', top: '113vh', right: '2vw', width: 'clamp(72px, 9vw, 120px)',
            gears: [{ cx: 110, cy: 110, teeth: 16, pitch: 76, depth: 11, spokes: 5, spokePhase: 0.4 }]
        });
        buildDraftingPart(far, {
            name: 'far-crosshair-b', mechanism: 'drafting-crosshair', running: false,
            viewBox: '0 0 160 160', top: '124vh', left: '8vw', width: 'clamp(64px, 7vw, 96px)',
            variant: 'crosshair', cls: 'machine-part--hide-mobile'
        });
        gearCluster(far, {
            name: 'far-gear-g', cls: 'machine-part--hide-mobile', mechanism: 'far-gear', running: true,
            viewBox: '0 0 220 220', top: '135vh', left: '-2vw', width: 'clamp(86px, 11vw, 138px)',
            gears: [{ cx: 110, cy: 110, teeth: 24, pitch: 78, depth: 12, spokes: 8, spin: 'far-gear-g', turns: 0.42 }]
        });
        buildDraftingPart(far, {
            name: 'far-schematic-b', cls: 'machine-part--hide-mobile', mechanism: 'schematic', running: false,
            viewBox: '0 0 190 150', top: '146vh', right: '6vw', width: 'clamp(78px, 9vw, 116px)',
            variant: 'schematic'
        });
        buildSpringPart(far, {
            name: 'far-spring-c', mechanism: 'spring', running: false,
            viewBox: '0 0 120 240', top: '157vh', left: '3vw', width: 'clamp(54px, 6vw, 86px)', coils: 9
        });
        gearCluster(far, {
            name: 'far-gear-h', cls: 'machine-part--hide-mobile', mechanism: 'idle-gear', running: false,
            viewBox: '0 0 220 220', top: '168vh', right: '-1vw', width: 'clamp(78px, 10vw, 128px)',
            gears: [{ cx: 110, cy: 110, teeth: 18, pitch: 76, depth: 11, spokes: 6, spokePhase: 0.25 }]
        });
        buildDraftingPart(far, {
            name: 'far-hatch-b', cls: 'machine-part--hide-mobile', mechanism: 'drafting-hatch', running: false,
            viewBox: '0 0 200 140', top: '179vh', left: '7vw', width: 'clamp(80px, 9vw, 114px)',
            variant: 'hatch'
        });
        gearCluster(far, {
            name: 'far-gear-i', mechanism: 'idle-gear', running: false,
            viewBox: '0 0 220 220', top: '189vh', left: '1vw', width: 'clamp(72px, 9vw, 118px)',
            gears: [{ cx: 110, cy: 110, teeth: 20, pitch: 78, depth: 12, spokes: 6, spokePhase: 0.5 }]
        });
    }

    function buildMid() {
        if (!mid) return;
        gearCluster(mid, {
            name: 'mid-gear-pair', mechanism: 'running-gear-pair', running: true,
            viewBox: '0 0 260 250', top: '4vh', left: '-2.5vw', width: 'clamp(130px, 16vw, 225px)',
            gears: [
                { cx: 96, cy: 152, teeth: 24, pitch: 72, depth: 10, spokes: 6, spokePhase: 0.2, spin: 'mid-gear-big', turns: 1.2 },
                { cx: 189, cy: 87, teeth: 14, pitch: 42, depth: 9, spokes: 5, spokePhase: 0.4, spin: 'mid-gear-small', turns: -1.2 * 24 / 14, spinPhase: 14 }
            ],
            axis: true
        });
        buildCamPart(mid, {
            name: 'mid-cam-a', mechanism: 'cam-follower', running: true,
            viewBox: '0 0 220 290', top: '12vh', right: '0vw', width: 'clamp(112px, 13vw, 185px)',
            turns: 1.1, phase: 0
        });
        buildLinkagePart(mid, {
            name: 'mid-linkage-a', mechanism: 'linkage-arm', running: true,
            viewBox: '0 0 240 230', top: '23vh', left: '1vw', width: 'clamp(118px, 13vw, 190px)',
            turns: 1.0, phase: 0
        });
        buildSpringPart(mid, {
            name: 'mid-spring-a', cls: 'machine-part--hide-mobile', mechanism: 'spring', running: false,
            viewBox: '0 0 120 240', top: '32vh', right: '2vw', width: 'clamp(78px, 9vw, 132px)', coils: 9
        });
        buildBeltPart(mid, {
            name: 'mid-belt-a', mechanism: 'belt-drive', running: true,
            viewBox: '0 0 250 130', top: '42vh', left: '-2vw', width: 'clamp(132px, 15vw, 220px)',
            turns: 1.3, phase: 0
        });
        buildDraftingPart(mid, {
            name: 'mid-hatch-a', cls: 'machine-part--hide-mobile', mechanism: 'drafting-hatch', running: false,
            viewBox: '0 0 200 140', top: '50vh', right: '7vw', width: 'clamp(80px, 9vw, 118px)',
            variant: 'hatch'
        });
        gearCluster(mid, {
            name: 'mid-gear-train', mechanism: 'idle-gear-train', running: false,
            viewBox: '0 0 300 230', top: '58vh', right: '-2vw', width: 'clamp(126px, 15vw, 215px)',
            gears: [
                { cx: 195, cy: 128, teeth: 20, pitch: 64, depth: 10, spokes: 6, spokePhase: 0.15 },
                { cx: 106, cy: 96, teeth: 14, pitch: 44, depth: 9, spokes: 5, spokePhase: 0.35 },
                { cx: 250, cy: 74, teeth: 10, pitch: 32, depth: 7, spokes: 4, spokePhase: 0.5 }
            ],
            extra: function (svg) {
                svg.appendChild(svgNode('line', { x1: 195, y1: 20, x2: 195, y2: 210, class: 'm-line m-dash m-fine' }));
                svg.appendChild(svgNode('line', { x1: 20, y1: 128, x2: 280, y2: 128, class: 'm-line m-dash m-fine' }));
            }
        });
        buildLinkagePart(mid, {
            name: 'mid-linkage-b', cls: 'machine-part--hide-mobile', mechanism: 'linkage-arm-idle', running: false,
            viewBox: '0 0 240 230', top: '70vh', left: '2vw', width: 'clamp(112px, 13vw, 185px)',
            turns: -1.0, phase: 0.3
        });
        buildPistonPart(mid, {
            name: 'mid-piston-a', mechanism: 'slider-crank-piston', running: true,
            viewBox: '0 0 240 270', top: '81vh', right: '1vw', width: 'clamp(105px, 12vw, 172px)',
            turns: 1.8, phase: 0
        });
        buildPulleyPart(mid, {
            name: 'mid-pulley-a', cls: 'machine-part--hide-mobile', mechanism: 'pulley-block', running: true,
            viewBox: '0 0 200 240', top: '92vh', left: '0vw', width: 'clamp(96px, 11vw, 160px)',
            turns: 1.2, phase: 0
        });
        gearCluster(mid, {
            name: 'mid-gear-single', mechanism: 'idle-gear', running: false,
            viewBox: '0 0 220 220', top: '102vh', right: '3vw', width: 'clamp(90px, 10vw, 148px)',
            gears: [{ cx: 110, cy: 110, teeth: 18, pitch: 78, depth: 12, spokes: 6, spokePhase: 0.3 }]
        });
        buildDraftingPart(mid, {
            name: 'mid-crosshair-a', cls: 'machine-part--hide-mobile', mechanism: 'drafting-crosshair', running: false,
            viewBox: '0 0 160 160', top: '111vh', left: '7vw', width: 'clamp(68px, 8vw, 108px)',
            variant: 'crosshair'
        });
        buildSpringPart(mid, {
            name: 'mid-spring-b', mechanism: 'spring', running: false,
            viewBox: '0 0 120 240', top: '121vh', right: '1vw', width: 'clamp(76px, 9vw, 130px)', coils: 8
        });
        gearCluster(mid, {
            name: 'mid-gear-pair-b', mechanism: 'idle-gear-pair', running: false,
            viewBox: '0 0 260 250', top: '132vh', left: '-2vw', width: 'clamp(130px, 15vw, 220px)',
            gears: [
                { cx: 96, cy: 152, teeth: 22, pitch: 72, depth: 10, spokes: 6, spokePhase: 0.2 },
                { cx: 189, cy: 87, teeth: 13, pitch: 42, depth: 9, spokes: 5, spokePhase: 0.4 }
            ],
            axis: true
        });
        buildCamPart(mid, {
            name: 'mid-cam-b', cls: 'machine-part--hide-mobile', mechanism: 'cam-schematic', running: false,
            viewBox: '0 0 220 290', top: '145vh', right: '0vw', width: 'clamp(108px, 12vw, 178px)',
            turns: -1.0, phase: 0.4
        });
        buildBeltPart(mid, {
            name: 'mid-belt-b', cls: 'machine-part--hide-mobile', mechanism: 'belt-schematic', running: false,
            viewBox: '0 0 250 130', top: '157vh', left: '-1vw', width: 'clamp(126px, 14vw, 210px)',
            turns: -1.25, phase: 0.2
        });
        buildLinkagePart(mid, {
            name: 'mid-linkage-c', mechanism: 'linkage-arm-idle', running: false,
            viewBox: '0 0 240 230', top: '169vh', right: '1vw', width: 'clamp(112px, 13vw, 185px)',
            turns: 1.05, phase: 0.6
        });
        buildDraftingPart(mid, {
            name: 'mid-bearing-a', cls: 'machine-part--hide-mobile', mechanism: 'drafting-bearing', running: false,
            viewBox: '0 0 180 140', top: '181vh', left: '4vw', width: 'clamp(84px, 9vw, 124px)',
            variant: 'bearing'
        });
    }

    function buildNear() {
        if (!near) return;
        gearCluster(near, {
            name: 'near-gear-pair', mechanism: 'running-gear-pair', running: true,
            viewBox: '0 0 260 250', top: '5vh', left: '-4vw', width: 'clamp(168px, 21vw, 315px)',
            gears: [
                { cx: 96, cy: 152, teeth: 26, pitch: 74, depth: 11, spokes: 6, spokePhase: 0.2, spin: 'near-gear-big', turns: 1.5 },
                { cx: 192, cy: 86, teeth: 15, pitch: 42, depth: 9, spokes: 5, spokePhase: 0.4, spin: 'near-gear-small', turns: -1.5 * 26 / 15, spinPhase: 14 }
            ],
            axis: true
        });
        buildCamPart(near, {
            name: 'near-cam-a', mechanism: 'cam-follower', running: true,
            viewBox: '0 0 220 290', top: '14vh', right: '-1.5vw', width: 'clamp(145px, 17vw, 255px)',
            turns: 1.5, phase: 0
        });
        buildBeltPart(near, {
            name: 'near-belt-a', cls: 'machine-part--hide-mobile', mechanism: 'belt-schematic', running: false,
            viewBox: '0 0 250 130', top: '31vh', left: '-3vw', width: 'clamp(160px, 19vw, 285px)',
            turns: 1.6, phase: 0
        });
        buildPistonPart(near, {
            name: 'near-piston-a', mechanism: 'slider-crank-piston', running: true,
            viewBox: '0 0 240 270', top: '42vh', right: '-2vw', width: 'clamp(142px, 16vw, 240px)',
            turns: 2.1, phase: 0
        });
        buildLinkagePart(near, {
            name: 'near-linkage-a', cls: 'machine-part--hide-mobile', mechanism: 'linkage-arm-idle', running: false,
            viewBox: '0 0 240 230', top: '55vh', left: '-1vw', width: 'clamp(136px, 15vw, 225px)',
            turns: 1.2, phase: 0
        });
        gearCluster(near, {
            name: 'near-gear-single', mechanism: 'far-gear', running: true,
            viewBox: '0 0 220 220', top: '67vh', right: '1vw', width: 'clamp(136px, 15vw, 225px)',
            gears: [{ cx: 110, cy: 110, teeth: 22, pitch: 78, depth: 12, spokes: 7, spin: 'near-gear-single', turns: 1.1 }],
            axis: true
        });
        buildPulleyPart(near, {
            name: 'near-pulley-a', cls: 'machine-part--hide-mobile', mechanism: 'pulley-schematic', running: false,
            viewBox: '0 0 200 240', top: '79vh', left: '1vw', width: 'clamp(130px, 15vw, 220px)',
            turns: 1.4, phase: 0
        });
        gearCluster(near, {
            name: 'near-gear-pair-b', mechanism: 'running-gear-pair', running: true,
            viewBox: '0 0 260 250', top: '90vh', right: '-4vw', width: 'clamp(170px, 21vw, 310px)',
            gears: [
                { cx: 96, cy: 152, teeth: 24, pitch: 74, depth: 11, spokes: 6, spin: 'near-gear-pair-b-big', turns: -1.35 },
                { cx: 192, cy: 86, teeth: 14, pitch: 42, depth: 9, spokes: 5, spin: 'near-gear-pair-b-small', turns: 1.35 * 24 / 14, spinPhase: 13 }
            ],
            axis: true
        });
        buildCamPart(near, {
            name: 'near-cam-b', cls: 'machine-part--hide-mobile', mechanism: 'cam-schematic', running: false,
            viewBox: '0 0 220 290', top: '106vh', left: '-1vw', width: 'clamp(140px, 16vw, 245px)',
            turns: -1.4, phase: 0.35
        });
        buildBeltPart(near, {
            name: 'near-belt-b', mechanism: 'belt-drive', running: true,
            viewBox: '0 0 250 130', top: '119vh', right: '-2vw', width: 'clamp(155px, 18vw, 275px)',
            turns: -1.5, phase: 0.15
        });
        buildPistonPart(near, {
            name: 'near-piston-b', cls: 'machine-part--hide-mobile', mechanism: 'piston-schematic', running: false,
            viewBox: '0 0 240 270', top: '133vh', left: '0vw', width: 'clamp(140px, 16vw, 240px)',
            turns: -1.9, phase: 0.4
        });
        gearCluster(near, {
            name: 'near-gear-pair-c', mechanism: 'running-gear-pair', running: true,
            viewBox: '0 0 260 250', top: '147vh', left: '-3vw', width: 'clamp(165px, 20vw, 300px)',
            gears: [
                { cx: 96, cy: 152, teeth: 25, pitch: 74, depth: 11, spokes: 6, spin: 'near-gear-pair-c-big', turns: 1.4 },
                { cx: 192, cy: 86, teeth: 14, pitch: 42, depth: 9, spokes: 5, spin: 'near-gear-pair-c-small', turns: -1.4 * 25 / 14, spinPhase: 14 }
            ],
            axis: true
        });
        buildLinkagePart(near, {
            name: 'near-linkage-b', cls: 'machine-part--hide-mobile', mechanism: 'linkage-arm-idle', running: false,
            viewBox: '0 0 240 230', top: '161vh', right: '1vw', width: 'clamp(136px, 15vw, 225px)',
            turns: -1.15, phase: 0.2
        });
        gearCluster(near, {
            name: 'near-gear-single-b', mechanism: 'idle-gear', running: false,
            viewBox: '0 0 220 220', top: '175vh', left: '2vw', width: 'clamp(136px, 15vw, 225px)',
            gears: [{ cx: 110, cy: 110, teeth: 20, pitch: 78, depth: 12, spokes: 6, spokePhase: 0.3 }],
            axis: true
        });
        buildBeltPart(near, {
            name: 'near-belt-c', cls: 'machine-part--hide-mobile', mechanism: 'belt-schematic', running: false,
            viewBox: '0 0 250 130', top: '187vh', right: '-2vw', width: 'clamp(155px, 18vw, 270px)',
            turns: 1.45, phase: 0.1
        });
    }

    function buildFore() {
        if (!fore) return;
        buildRuler(fore, 'left');
        buildRuler(fore, 'right');
        var cfgs = [
            { name: 'fore-gear-a', top: '2vh', right: '-12vw', turns: 0.4, running: true },
            { name: 'fore-gear-b', top: '34vh', left: '-14vw', turns: 0, running: false },
            { name: 'fore-gear-c', top: '68vh', right: '-11vw', turns: 0, running: false },
            { name: 'fore-gear-d', top: '100vh', left: '-13vw', turns: -0.36, running: true },
            { name: 'fore-gear-e', top: '132vh', right: '-12vw', turns: 0, running: false },
            { name: 'fore-gear-f', top: '164vh', left: '-12vw', turns: 0, running: false }
        ];
        cfgs.forEach(function (cfg) {
            gearCluster(fore, {
                name: cfg.name, cls: 'machine-part--hide-mobile',
                mechanism: cfg.running ? 'foreground-gear' : 'foreground-gear-idle',
                running: cfg.running,
                viewBox: '0 0 360 360', top: cfg.top, left: cfg.left, right: cfg.right,
                width: 'clamp(230px, 31vw, 470px)',
                gears: [{
                    cx: 180, cy: 180, teeth: 34, pitch: 148, depth: 20,
                    spokes: 8, spin: cfg.running ? cfg.name : null, turns: cfg.turns
                }],
                axis: true
            });
        });
        buildDraftingPart(fore, {
            name: 'fore-registration-a', mechanism: 'drafting-crosshair', running: false,
            viewBox: '0 0 160 160', top: '18vh', left: '1.5vw', width: 'clamp(48px, 5vw, 72px)', variant: 'crosshair'
        });
        buildDraftingPart(fore, {
            name: 'fore-registration-b', mechanism: 'drafting-crosshair', running: false,
            viewBox: '0 0 160 160', top: '118vh', right: '1.5vw', width: 'clamp(48px, 5vw, 72px)', variant: 'crosshair'
        });
    }

    function setData(el, key, value) {
        if (el.dataset[key] !== value) el.dataset[key] = value;
    }

    function createUseCopy(part) {
        var el = document.createElement('div');
        el.className = part.className;
        el.dataset.mechanism = part.mechanism;
        el.dataset.running = part.running;
        el.dataset.layer = part.layerName;
        var style = el.style;
        if (part.style.top != null) style.top = part.style.top;
        if (part.style.left != null) style.left = part.style.left;
        if (part.style.right != null) style.right = part.style.right;
        if (part.style.width != null) style.width = part.style.width;
        var svg = svgNode('svg', {
            viewBox: part.viewBox,
            'aria-hidden': 'true',
            focusable: 'false',
            class: 'machine-svg'
        });
        var rotors = part.src.getAttribute('data-rotors');
        if (rotors != null) svg.setAttribute('data-rotors', rotors);
        svg.appendChild(svgNode('use', { href: '#' + part.srcId }));
        el.appendChild(svg);
        return el;
    }

    function createExtraCopy(extra) {
        if (!extra || extra.kind !== 'ruler') return null;
        var ruler = document.createElement('div');
        ruler.className = extra.className;
        ruler.dataset.mechanism = extra.mechanism;
        ruler.dataset.running = 'false';
        ruler.dataset.layer = extra.layerName;
        return ruler;
    }

    function buildBands() {
        var isDefault = !sections.length;
        var sceneIds = isDefault ? ['default'] : sections.map(function (section) { return section._sceneId; });

        sceneIds.forEach(function (sceneId, idx) {
            var band = document.createElement('div');
            band.className = 'scroll-glow-band' + (isDefault ? ' scroll-glow-band--full' : '');
            band.dataset.scene = sceneId;
            band.dataset.bandIndex = String(idx);
            var a = idx === 0 && glowSourceA ? glowSourceA : (glowSourceA ? glowSourceA.cloneNode(false) : document.createElement('span'));
            var b = idx === 0 && glowSourceB ? glowSourceB : (glowSourceB ? glowSourceB.cloneNode(false) : document.createElement('span'));
            if (!a.className) a.className = 'scroll-bg__glow scroll-bg__glow--a';
            if (!b.className) b.className = 'scroll-bg__glow scroll-bg__glow--b';
            band.appendChild(a);
            band.appendChild(b);
            bg.insertBefore(band, LAYERS[0].el || bg.firstChild);
            glowBands.push({ el: band, a: a, b: b });
            glowA.push(a);
            glowB.push(b);
            sceneBands.push({ index: idx, sceneId: sceneId, glowEl: band });
        });

        LAYERS.forEach(function (layer) {
            if (!layer.el) { layer.bands = []; return; }
            layer.bands = [];
            sceneIds.forEach(function (sceneId, idx) {
                var band = document.createElement('div');
                band.className = 'machine-band' + (isDefault ? ' machine-band--full' : '');
                band.dataset.scene = sceneId;
                band.dataset.bandIndex = String(idx);
                if (layer.name === 'far') {
                    var grid = document.createElement('div');
                    grid.className = 'machine-grid';
                    band.appendChild(grid);
                }
                (extrasByLayer[layer.name] || []).forEach(function (extra) {
                    var extraEl = createExtraCopy(extra);
                    if (extraEl) band.appendChild(extraEl);
                });
                (partsByLayer[layer.name] || []).forEach(function (part) {
                    var copy = createUseCopy(part);
                    if (idx === 0 && !part._measureEl) part._measureEl = copy;
                    band.appendChild(copy);
                });
                band._clip = '';
                layer.el.appendChild(band);
                layer.bands.push(band);
            });
        });
    }

    function buildMachine() {
        LAYERS.forEach(function (layer) {
            if (!layer.el) return;
            layer.el.dataset.parallax = layer.name;
            layer.el.dataset.rate = String(layer.travel);
        });
        sourceSvg = svgNode('svg', {
            class: 'machine-source',
            'aria-hidden': 'true',
            focusable: 'false',
            width: '0',
            height: '0'
        });
        sourceDefs = svgNode('defs');
        sourceSvg.appendChild(sourceDefs);
        bg.appendChild(sourceSvg);
        buildFar();
        buildMid();
        buildNear();
        buildFore();
        buildBands();
        bg.dataset.machine = 'ready';
    }

    function measureLayout() {
        var y = currentScrollY();
        viewportWidth = window.innerWidth || 1;
        viewportHeight = window.innerHeight || 1;
        docHeight = document.documentElement.scrollHeight;
        maxScroll = Math.max(0, docHeight - viewportHeight);
        layerHeight = 0;
        if (LAYERS[0].el) {
            layerHeight = LAYERS[0].el.getBoundingClientRect().height || viewportHeight * 2.4;
        }
        sections.forEach(function (section) {
            var rect = section.getBoundingClientRect();
            section._top = rect.top + y;
            section._height = rect.height;
            section._bottom = section._top + rect.height;
        });
        for (var i = 0; i < parts.length; i++) {
            var part = parts[i];
            var measureEl = part._measureEl;
            part._top = measureEl ? measureEl.offsetTop : 0;
            part._height = measureEl ? measureEl.offsetHeight : 0;
            part._measured = true;
        }
    }

    function setLayerTranslate(layer, px) {
        if (!layer || !layer.el) return;
        layerTranslate[layer.name] = px;
        var value = px.toFixed(2);
        if (layer._translate === value) return;
        layer._translate = value;
        layer.el.style.transform = 'translate3d(0, ' + value + 'px, 0)';
    }

    function setGlow(el, x, y) {
        if (!el) return;
        var tx = x.toFixed(2), ty = y.toFixed(2);
        if (el._tx === tx && el._ty === ty) return;
        el._tx = tx;
        el._ty = ty;
        el.style.transform = 'translate3d(' + tx + 'px, ' + ty + 'px, 0)';
    }

    function applyParallax(progress) {
        var base = -viewportHeight * progress / 100;
        LAYERS.forEach(function (layer) {
            if (!layer.el) return;
            var px = base * layer.travel;
            setLayerTranslate(layer, px);
            var key = 'par' + layer.name.charAt(0).toUpperCase() + layer.name.slice(1);
            bg.dataset[key] = px.toFixed(2);
        });
    }

    function updateGlows(progress) {
        var ax = -0.10 * viewportWidth * progress;
        var ay = 0.18 * viewportHeight * progress;
        var bx = 0.12 * viewportWidth * progress;
        var by = -0.16 * viewportHeight * progress;
        for (var i = 0; i < glowA.length; i++) setGlow(glowA[i], ax, ay);
        for (var j = 0; j < glowB.length; j++) setGlow(glowB[j], bx, by);
    }

    function setClip(el, value, key) {
        if (!el) return;
        if (el[key] === value) return;
        el[key] = value;
        el.style.clipPath = value;
    }

    function updateBands(y) {
        if (!sections.length || !sceneBands.length) return;
        var vh = viewportHeight;
        var lh = layerHeight;
        var collapsed = 'inset(0 0 100% 0)';
        for (var i = 0; i < sections.length; i++) {
            var section = sections[i];
            var top = section._top - y;
            var bottom = section._bottom - y;
            var visible = bottom > 0 && top < vh;
            var sceneBand = sceneBands[i];
            if (!sceneBand) continue;
            if (!visible) {
                setClip(sceneBand.glowEl, collapsed, '_clip');
                for (var l = 0; l < LAYERS.length; l++) {
                    var layer = LAYERS[l];
                    var hiddenBand = layer.bands && layer.bands[i];
                    if (hiddenBand) setClip(hiddenBand, collapsed, '_clip');
                }
                continue;
            }
            var gTop = Math.max(0, top);
            var gBottom = Math.max(0, vh - bottom);
            setClip(sceneBand.glowEl, 'inset(' + gTop.toFixed(2) + 'px 0 ' + gBottom.toFixed(2) + 'px 0)', '_clip');
            for (var j = 0; j < LAYERS.length; j++) {
                var lay = LAYERS[j];
                var band = lay.bands && lay.bands[i];
                if (!band) continue;
                var ty = layerTranslate[lay.name] || 0;
                var localTop = Math.max(0, Math.min(lh, top - ty));
                var localBottom = Math.max(0, Math.min(lh, bottom - ty));
                var value;
                if (lh <= 0 || localBottom <= localTop) value = collapsed;
                else value = 'inset(' + localTop.toFixed(2) + 'px 0 ' + (lh - localBottom).toFixed(2) + 'px 0)';
                setClip(band, value, '_clip');
            }
        }
    }

    function updateForeground(progress) {
        var text = progress.toFixed(4);
        if (bar && bar._progress !== text) {
            bar._progress = text;
            bar.style.transform = 'scaleX(' + text + ')';
        }
        if (railDot && railDot._progress !== text) {
            railDot._progress = text;
            var offset = (progress * 140).toFixed(2);
            railDot.style.transform = 'translate(-50%, calc(-50% + ' + offset + 'px))';
        }
    }

    function updateActive(y) {
        var next = null;
        if (sections.length) {
            if (y >= maxScroll - 0.5) {
                next = sections[sections.length - 1];
            } else {
                var probe = y + viewportHeight * 0.55;
                next = sections[0];
                for (var i = 0; i < sections.length; i++) {
                    if (sections[i]._top <= probe + 0.5) next = sections[i];
                }
            }
        }
        if (!sections.length) {
            if (root.dataset.scene !== 'default') root.dataset.scene = 'default';
            setData(bg, 'scene', 'default');
            setData(foreRoot, 'scene', 'default');
            setData(bg, 'sceneIndex', '00');
            setData(bg, 'sceneLabel', 'Page');
            return;
        }
        if (next === activeSection) return;
        activeSection = next;
        sections.forEach(function (section) {
            setData(section, 'sceneActive', section === next ? 'true' : 'false');
        });
        setData(bg, 'scene', next._sceneId);
        setData(foreRoot, 'scene', next._sceneId);
        setData(bg, 'sceneIndex', next._sceneIndex);
        setData(bg, 'sceneLabel', next._sceneLabel);
        root.dataset.scene = next._sceneId;
    }

    function partVisible(part) {
        if (!part || !part._measured) return true;
        if (!(part._height > 0)) return false;
        var ly = layerTranslate[part.layerName] || 0;
        var top = part._top + ly;
        return top + part._height > 0 && top < viewportHeight;
    }

    function updateMachine(progress) {
        for (var i = 0; i < machineUpdates.length; i++) {
            var update = machineUpdates[i];
            if (update.part && !partVisible(update.part)) continue;
            update.fn(progress);
        }
    }

    function applyStaticFrame() {
        var y = currentScrollY();
        var progress = progressFor(y);
        var staticP = 0.30;
        applyParallax(staticP);
        updateGlows(staticP);
        updateBands(y);
        updateMachine(staticP);
        updateForeground(progress);
        updateActive(y);
        bg.dataset.bgP = staticP.toFixed(3);
        bg.dataset.scrollProgress = '0.300';
        root.dataset.scrollProgress = progress.toFixed(4);
        bg.dataset.bgState = hidden ? 'hidden' : 'static';
    }

    function update(y) {
        if (hidden) return;
        if (typeof y !== 'number') y = currentScrollY();
        var progress = progressFor(y);
        updateForeground(progress);
        updateActive(y);
        root.dataset.scrollProgress = progress.toFixed(4);
        if (reduced) {
            updateBands(y);
            bg.dataset.bgP = '0.300';
            bg.dataset.scrollProgress = '0.300';
            bg.dataset.bgState = 'static';
            return;
        }
        applyParallax(progress);
        updateGlows(progress);
        updateBands(y);
        updateMachine(progress);
        bg.dataset.bgP = progress.toFixed(3);
        bg.dataset.scrollProgress = progress.toFixed(3);
        bg.dataset.bgState = hidden ? 'hidden' : 'running';
    }

    function onScroll() {
        if (hidden) return;
        update();
    }

    function refreshLayout() {
        measureLayout();
        if (reduced) applyStaticFrame();
        else update();
    }

    function onResize() {
        if (resizeRaf) return;
        resizeRaf = window.requestAnimationFrame(function () {
            resizeRaf = 0;
            refreshLayout();
        });
    }

    if (far && mid && near && fore) buildMachine();
    LAYERS.forEach(function (layer) {
        if (layer.el) layer.el._translate = '';
    });
    measureLayout();
    root.dataset.motion = reduced ? 'reduced' : 'animated';
    if (reduced) applyStaticFrame();
    else update();

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('load', refreshLayout);

    document.addEventListener('visibilitychange', function () {
        hidden = document.hidden;
        if (hidden) {
            bg.dataset.bgState = reduced ? 'static' : 'hidden';
        } else {
            update();
        }
    });

    if (window.ResizeObserver) {
        var resizeObserver = new ResizeObserver(onResize);
        if (document.body) resizeObserver.observe(document.body);
        sections.forEach(function (section) {
            resizeObserver.observe(section);
        });
    }
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { refreshLayout(); });
    }

    function onMotionChange() {
        reduced = motionQuery.matches;
        root.dataset.motion = reduced ? 'reduced' : 'animated';
        if (reduced) {
            applyStaticFrame();
        } else {
            update();
        }
    }
    if (motionQuery) {
        if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
        else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
    }
})();
