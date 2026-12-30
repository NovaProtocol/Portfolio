/* Multi-layer scroll parallax backdrop and foreground scroll indicators.
   Each content section owns a backdrop scene composed of four depth layers
   (far, mid, near, foreground overlay). Every scene translates its layers at
   their own rate across the full page scroll, and each scene is clipped by its
   owning section with the solid separator block above it. Running
   mechanisms turn with scroll progress, idle parts stay locked, and no content
   is hidden or revealed on scroll. */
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
    var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var reduced = motionQuery ? motionQuery.matches : false;
    var hidden = false;
    var resizeRaf = 0;
    var viewportWidth = 0;
    var viewportHeight = 0;
    var docHeight = 0;
    var maxScroll = 0;
    var activeScene = null;
    var bar = document.querySelector('.scroll-progress__bar');
    var railDot = document.querySelector('.scroll-rail__dot');
    var glowA = bg.querySelector('.scroll-bg__glow--a');
    var glowB = bg.querySelector('.scroll-bg__glow--b');

    /* Travel in viewport-heights over a full scroll. Each layer moves by its
       own rate so layers slide relative to one another. */
    var LAYERS = [
        { name: 'far', travel: 14 },
        { name: 'mid', travel: 34 },
        { name: 'near', travel: 62 },
        { name: 'fore', travel: 100 }
    ];
    var LAYER_TRAVEL = { far: 14, mid: 34, near: 62, fore: 100 };
    var scenes = [];
    var currentUpdates = [];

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

    function svgNode(name, attrs) {
        var node = document.createElementNS(SVG_NS, name);
        if (attrs) {
            Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
        }
        return node;
    }

    function addPart(layer, cfg) {
        if (!layer) return null;
        var part = document.createElement('div');
        part.className = 'machine-part machine-part--' + cfg.name + (cfg.cls ? ' ' + cfg.cls : '');
        part.dataset.mechanism = cfg.mechanism;
        part.dataset.running = cfg.running ? 'true' : 'false';
        part.dataset.layer = layer.dataset.parallax || '';
        if (cfg.f != null) part.dataset.f = String(cfg.f);
        var style = part.style;
        style.top = cfg.top;
        if (cfg.left != null) style.left = cfg.left;
        if (cfg.right != null) style.right = cfg.right;
        style.width = cfg.width;
        var svg = svgNode('svg', {
            viewBox: cfg.viewBox,
            'aria-hidden': 'true',
            focusable: 'false',
            class: 'machine-svg'
        });
        part.appendChild(svg);
        layer.appendChild(part);
        return svg;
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
        currentUpdates.push(function (p) {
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
            currentUpdates.push(function (p) {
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
            currentUpdates.push(function (p) {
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
                currentUpdates.push(function (p) {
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
        if (cfg.running) currentUpdates.push(applyLinkage);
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
            currentUpdates.push(function (p) {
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

    /* Circuit board traces, chip package and pads. Running traces animate
       their dash offset with scroll progress. */
    function buildCircuitPart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var variant = cfg.variant || 'chip';
        var traces = [];
        function trace(d) {
            var path = svgNode('path', { d: d, class: 'm-line machine-trace' });
            svg.appendChild(path);
            traces.push(path);
        }
        function pad(cx, cy, r) {
            svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: r || 4, class: 'm-body m-line' }));
            svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: (r || 4) * 0.38, class: 'm-fill' }));
        }
        var i;
        if (variant === 'chip') {
            svg.appendChild(svgNode('rect', { x: 72, y: 44, width: 76, height: 64, rx: 4, class: 'm-body m-line' }));
            svg.appendChild(svgNode('rect', { x: 84, y: 56, width: 52, height: 40, rx: 2, class: 'm-line' }));
            for (i = 0; i < 6; i++) {
                var pinY = 52 + i * 10;
                svg.appendChild(svgNode('line', { x1: 56, y1: pinY, x2: 72, y2: pinY, class: 'm-line' }));
                svg.appendChild(svgNode('line', { x1: 148, y1: pinY, x2: 164, y2: pinY, class: 'm-line' }));
                if (i % 2 === 0) {
                    svg.appendChild(svgNode('circle', { cx: 50, cy: pinY, r: 3.2, class: 'm-body m-line' }));
                    svg.appendChild(svgNode('circle', { cx: 170, cy: pinY, r: 3.2, class: 'm-body m-line' }));
                }
            }
            trace('M50 52H26V22H10');
            trace('M170 72H194V42H210');
            trace('M50 62H34V110H18');
            trace('M170 82H186V122H202');
            pad(10, 22, 4);
            pad(210, 42, 4);
            pad(18, 110, 4);
            pad(202, 122, 4);
            svg.appendChild(svgNode('line', { x1: 110, y1: 26, x2: 110, y2: 132, class: 'm-line m-dash m-fine' }));
        } else {
            svg.appendChild(svgNode('rect', { x: 34, y: 62, width: 44, height: 44, rx: 4, class: 'm-body m-line' }));
            trace('M56 62V28H18');
            trace('M78 84H132V52H188');
            trace('M56 106V136H112');
            trace('M132 84V118H166');
            pad(18, 28, 4.5);
            pad(188, 52, 4.5);
            pad(112, 136, 4.5);
            pad(166, 118, 4.5);
            pad(132, 84, 3.5);
            svg.appendChild(svgNode('circle', { cx: 56, cy: 84, r: 7, class: 'm-body m-line' }));
            svg.appendChild(svgNode('circle', { cx: 56, cy: 84, r: 2.5, class: 'm-fill' }));
            svg.appendChild(svgNode('line', { x1: 10, y1: 84, x2: 210, y2: 84, class: 'm-line m-dash m-fine' }));
        }
        if (cfg.running) {
            traces.forEach(function (path, idx) {
                path.setAttribute('stroke-dasharray', '10 7');
                currentUpdates.push(function (p) {
                    path.setAttribute('stroke-dashoffset', (-(p * (cfg.turns || 1) + (cfg.phase || 0)) * (120 + idx * 18)).toFixed(2));
                });
            });
        }
    }

    /* Half-disc protractor with degree ticks, baseline and needle. */
    function buildProtractorPart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var cx = 110;
        var cy = 118;
        var r = 86;
        svg.appendChild(svgNode('path', {
            d: 'M' + (cx - r) + ' ' + cy + 'A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy,
            class: 'm-body m-line'
        }));
        svg.appendChild(svgNode('path', {
            d: 'M' + (cx - r * 0.72).toFixed(2) + ' ' + cy + 'A' + (r * 0.72).toFixed(2) + ' ' + (r * 0.72).toFixed(2) + ' 0 0 1 ' + (cx + r * 0.72).toFixed(2) + ' ' + cy,
            class: 'm-line'
        }));
        svg.appendChild(svgNode('line', { x1: cx - r - 14, y1: cy, x2: cx + r + 14, y2: cy, class: 'm-line' }));
        for (var i = 0; i <= 12; i++) {
            var a = Math.PI + (i / 12) * Math.PI;
            var long = i % 3 === 0;
            var x1 = cx + Math.cos(a) * r;
            var y1 = cy + Math.sin(a) * r;
            var x2 = cx + Math.cos(a) * (r - (long ? 14 : 8));
            var y2 = cy + Math.sin(a) * (r - (long ? 14 : 8));
            svg.appendChild(svgNode('line', {
                x1: x1.toFixed(2), y1: y1.toFixed(2), x2: x2.toFixed(2), y2: y2.toFixed(2),
                class: 'm-line' + (long ? '' : ' m-fine')
            }));
        }
        svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: 4, class: 'm-body m-line' }));
        svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: 1.6, class: 'm-fill' }));
        svg.appendChild(svgNode('line', { x1: cx, y1: cy, x2: cx + 46, y2: cy - 54, class: 'm-line m-dash m-fine' }));
    }

    /* Concentric award rosette with radial ticks and a petal outline. */
    function buildRosettePart(layer, cfg) {
        var svg = addPart(layer, cfg);
        if (!svg) return;
        var cx = 100;
        var cy = 100;
        svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: 76, class: 'm-body m-line' }));
        svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: 62, class: 'm-line' }));
        svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: 24, class: 'm-line' }));
        svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: 7, class: 'm-body m-line' }));
        svg.appendChild(svgNode('circle', { cx: cx, cy: cy, r: 2.5, class: 'm-fill' }));
        var points = [];
        var count = cfg.petals || 8;
        for (var i = 0; i < count * 2; i++) {
            var a = (i / (count * 2)) * Math.PI * 2 - Math.PI / 2;
            var rad = i % 2 === 0 ? 76 : 46;
            points.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
        }
        svg.appendChild(svgNode('path', {
            d: 'M' + points.map(function (pt) {
                return pt[0].toFixed(2) + ' ' + pt[1].toFixed(2);
            }).join('L') + 'Z',
            class: 'm-line'
        }));
        for (var j = 0; j < 12; j++) {
            var b = (j / 12) * Math.PI * 2;
            svg.appendChild(svgNode('line', {
                x1: (cx + Math.cos(b) * 76).toFixed(2), y1: (cy + Math.sin(b) * 76).toFixed(2),
                x2: (cx + Math.cos(b) * 86).toFixed(2), y2: (cy + Math.sin(b) * 86).toFixed(2),
                class: 'm-line m-fine'
            }));
        }
        svg.appendChild(svgNode('line', { x1: 10, y1: 100, x2: 190, y2: 100, class: 'm-line m-dash m-fine' }));
        svg.appendChild(svgNode('line', { x1: 100, y1: 10, x2: 100, y2: 190, class: 'm-line m-dash m-fine' }));
    }

    function buildRuler(layer, side) {
        if (!layer) return;
        var ruler = document.createElement('div');
        ruler.className = 'fore-ruler fore-ruler--' + side;
        ruler.dataset.mechanism = 'drafting-ruler';
        ruler.dataset.running = 'false';
        layer.appendChild(ruler);
    }

    /* ---------------------------------------------------------------------
       Scene layout. Each content section gets a backdrop scene with four
       parallax layers. Parts sit at a screen fraction for the section's own
       scroll anchor so every scene composes around its content while the
       layers still travel at their own rates. The solid separator block at
       the section top clips one scene from the next.
       --------------------------------------------------------------------- */
    function sectionProgressAnchor(section) {
        if (!section) return 0.5;
        var vh = window.innerHeight || 1;
        var max = document.documentElement.scrollHeight - vh;
        if (max <= 0) return 0;
        var rect = section.getBoundingClientRect();
        var center = rect.top + currentScrollY() + rect.height / 2;
        return clamp((center - vh / 2) / max);
    }

    function partTop(scene, layerName, f) {
        var travel = LAYER_TRAVEL[layerName] || 0;
        return (f * 100 + travel * scene.pAnchor).toFixed(1) + 'vh';
    }

    function createScene(spec) {
        var el = document.createElement('div');
        el.className = 'backdrop-scene';
        el.id = 'backdrop-scene-' + spec.id;
        el.dataset.scene = spec.id;
        el.dataset.sceneIndex = String(spec.index);
        el.dataset.sceneLabel = spec.label;
        el.dataset.visible = 'false';
        el.dataset.active = 'false';
        var layers = {};
        ['far', 'mid', 'near'].forEach(function (name) {
            var layer = document.createElement('div');
            layer.className = 'machine-layer machine-layer--' + name;
            layer.dataset.parallax = name;
            layer.dataset.rate = String(LAYER_TRAVEL[name]);
            layer.dataset.sceneLayer = name;
            if (name === 'far') {
                var grid = document.createElement('div');
                grid.className = 'machine-grid';
                layer.appendChild(grid);
            }
            el.appendChild(layer);
            layers[name] = layer;
        });

        var fgEl = document.createElement('div');
        fgEl.className = 'fore-scene';
        fgEl.id = 'fore-scene-' + spec.id;
        fgEl.dataset.scene = spec.id;
        fgEl.dataset.sceneIndex = String(spec.index);
        fgEl.dataset.visible = 'false';
        fgEl.dataset.active = 'false';
        var foreLayer = document.createElement('div');
        foreLayer.className = 'machine-layer machine-layer--fore';
        foreLayer.dataset.parallax = 'fore';
        foreLayer.dataset.rate = String(LAYER_TRAVEL.fore);
        foreLayer.dataset.sceneLayer = 'fore';
        fgEl.appendChild(foreLayer);

        var anchor = null;
        if (spec.section) {
            anchor = document.createElement('div');
            anchor.className = 'scene-layer';
            anchor.setAttribute('aria-hidden', 'true');
            spec.section.insertBefore(anchor, spec.section.firstChild);
            anchor.appendChild(el);
            anchor.appendChild(fgEl);
        } else {
            bg.appendChild(el);
            foreRoot.appendChild(fgEl);
        }

        return {
            id: spec.id,
            index: spec.index,
            label: spec.label,
            el: el,
            fgEl: fgEl,
            anchor: anchor,
            layers: layers,
            foreLayer: foreLayer,
            updates: [],
            pAnchor: 0.5,
            section: spec.section || null,
            isLast: !!spec.isLast
        };
    }

    function buildHeroScene(scene) {
        var far = scene.layers.far;
        var mid = scene.layers.mid;
        var near = scene.layers.near;
        var fore = scene.foreLayer;
        gearCluster(far, {
            name: 'hero-far-gear', mechanism: 'far-gear', running: true, f: 0.22,
            top: partTop(scene, 'far', 0.22), left: '-1.5vw', width: 'clamp(72px, 9vw, 118px)',
            viewBox: '0 0 220 220',
            gears: [{ cx: 110, cy: 110, teeth: 18, pitch: 78, depth: 11, spokes: 6, spin: 'hero-far-gear', turns: 0.55 }]
        });
        gearCluster(far, {
            name: 'hero-far-pair', cls: 'machine-part--hide-mobile', mechanism: 'idle-gear-pair', running: false, f: 0.72,
            top: partTop(scene, 'far', 0.72), right: '1vw', width: 'clamp(120px, 15vw, 190px)',
            viewBox: '0 0 280 220',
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
        buildCamPart(mid, {
            name: 'hero-mid-cam', mechanism: 'cam-follower', running: true, f: 0.26,
            top: partTop(scene, 'mid', 0.26), right: '0vw', width: 'clamp(112px, 13vw, 185px)',
            viewBox: '0 0 220 290', turns: 1.1, phase: 0
        });
        buildDraftingPart(mid, {
            name: 'hero-mid-dimension', cls: 'machine-part--hide-mobile', mechanism: 'drafting-dimension', running: false, f: 0.68,
            top: partTop(scene, 'mid', 0.68), left: '2vw', width: 'clamp(82px, 9vw, 122px)',
            viewBox: '0 0 200 120', variant: 'dimension'
        });
        gearCluster(near, {
            name: 'hero-near-pair', mechanism: 'running-gear-pair', running: true, f: 0.32,
            top: partTop(scene, 'near', 0.32), left: '-4vw', width: 'clamp(168px, 21vw, 315px)',
            viewBox: '0 0 260 250',
            gears: [
                { cx: 96, cy: 152, teeth: 26, pitch: 74, depth: 11, spokes: 6, spokePhase: 0.2, spin: 'hero-near-big', turns: 1.5 },
                { cx: 192, cy: 86, teeth: 15, pitch: 42, depth: 9, spokes: 5, spokePhase: 0.4, spin: 'hero-near-small', turns: -1.5 * 26 / 15, spinPhase: 14 }
            ],
            axis: true
        });
        buildCamPart(near, {
            name: 'hero-near-cam', cls: 'machine-part--hide-mobile', mechanism: 'cam-schematic', running: false, f: 0.78,
            top: partTop(scene, 'near', 0.78), right: '-1.5vw', width: 'clamp(145px, 17vw, 255px)',
            viewBox: '0 0 220 290', turns: -1.4, phase: 0.35
        });
        buildRuler(fore, 'left');
        buildRuler(fore, 'right');
        gearCluster(fore, {
            name: 'hero-fore-gear', cls: 'machine-part--hide-mobile', mechanism: 'foreground-gear', running: true, f: 0.55,
            top: partTop(scene, 'fore', 0.55), right: '-12vw', width: 'clamp(230px, 31vw, 470px)',
            viewBox: '0 0 360 360',
            gears: [{ cx: 180, cy: 180, teeth: 34, pitch: 148, depth: 20, spokes: 8, spin: 'hero-fore-gear', turns: 0.4 }],
            axis: true
        });
        buildDraftingPart(fore, {
            name: 'hero-fore-registration', mechanism: 'drafting-crosshair', running: false, f: 0.2,
            top: partTop(scene, 'fore', 0.2), left: '1.5vw', width: 'clamp(48px, 5vw, 72px)',
            viewBox: '0 0 160 160', variant: 'crosshair'
        });
    }

    function buildAboutScene(scene) {
        var far = scene.layers.far;
        var mid = scene.layers.mid;
        var near = scene.layers.near;
        var fore = scene.foreLayer;
        buildDraftingPart(far, {
            name: 'about-far-schematic', mechanism: 'schematic', running: false, f: 0.3,
            top: partTop(scene, 'far', 0.3), right: '6vw', width: 'clamp(80px, 9vw, 120px)',
            viewBox: '0 0 190 150', variant: 'schematic'
        });
        buildSpringPart(far, {
            name: 'about-far-spring', cls: 'machine-part--hide-mobile', mechanism: 'spring', running: false, f: 0.76,
            top: partTop(scene, 'far', 0.76), left: '4vw', width: 'clamp(54px, 6vw, 86px)',
            viewBox: '0 0 120 240', coils: 8
        });
        buildLinkagePart(mid, {
            name: 'about-mid-linkage', mechanism: 'linkage-arm', running: true, f: 0.35,
            top: partTop(scene, 'mid', 0.35), left: '1vw', width: 'clamp(118px, 13vw, 190px)',
            viewBox: '0 0 240 230', turns: 0.8, phase: 0.2
        });
        buildDraftingPart(mid, {
            name: 'about-mid-bearing', cls: 'machine-part--hide-mobile', mechanism: 'drafting-bearing', running: false, f: 0.8,
            top: partTop(scene, 'mid', 0.8), right: '4vw', width: 'clamp(84px, 9vw, 124px)',
            viewBox: '0 0 180 140', variant: 'bearing'
        });
        buildBeltPart(near, {
            name: 'about-near-belt', cls: 'machine-part--hide-mobile', mechanism: 'belt-schematic', running: false, f: 0.42,
            top: partTop(scene, 'near', 0.42), right: '-3vw', width: 'clamp(160px, 19vw, 285px)',
            viewBox: '0 0 250 130', turns: 1.4, phase: 0.1
        });
        buildSpringPart(near, {
            name: 'about-near-spring', mechanism: 'spring', running: false, f: 0.82,
            top: partTop(scene, 'near', 0.82), left: '-1vw', width: 'clamp(130px, 15vw, 220px)',
            viewBox: '0 0 120 240', coils: 10
        });
        buildRuler(fore, 'left');
        buildRuler(fore, 'right');
        buildDraftingPart(fore, {
            name: 'about-fore-registration', mechanism: 'drafting-crosshair', running: false, f: 0.5,
            top: partTop(scene, 'fore', 0.5), left: '1.5vw', width: 'clamp(48px, 5vw, 72px)',
            viewBox: '0 0 160 160', variant: 'crosshair'
        });
        gearCluster(fore, {
            name: 'about-fore-gear', cls: 'machine-part--hide-mobile', mechanism: 'foreground-gear-idle', running: false, f: 0.28,
            top: partTop(scene, 'fore', 0.28), right: '-13vw', width: 'clamp(230px, 31vw, 470px)',
            viewBox: '0 0 360 360',
            gears: [{ cx: 180, cy: 180, teeth: 32, pitch: 148, depth: 20, spokes: 8 }],
            axis: true
        });
    }

    function buildSkillsScene(scene) {
        var far = scene.layers.far;
        var mid = scene.layers.mid;
        var near = scene.layers.near;
        var fore = scene.foreLayer;
        buildCircuitPart(far, {
            name: 'skills-far-circuit', mechanism: 'circuit', running: true, f: 0.25,
            top: partTop(scene, 'far', 0.25), left: '-1.5vw', width: 'clamp(96px, 11vw, 150px)',
            viewBox: '0 0 220 160', variant: 'chip', turns: -0.9
        });
        gearCluster(far, {
            name: 'skills-far-gear', cls: 'machine-part--hide-mobile', mechanism: 'idle-gear', running: false, f: 0.72,
            top: partTop(scene, 'far', 0.72), right: '2vw', width: 'clamp(78px, 9vw, 128px)',
            viewBox: '0 0 220 220',
            gears: [{ cx: 110, cy: 110, teeth: 20, pitch: 76, depth: 11, spokes: 6, spokePhase: 0.2 }]
        });
        gearCluster(mid, {
            name: 'skills-mid-pair', mechanism: 'running-gear-pair', running: true, f: 0.3,
            top: partTop(scene, 'mid', 0.3), right: '-2vw', width: 'clamp(126px, 15vw, 215px)',
            viewBox: '0 0 300 230',
            gears: [
                { cx: 195, cy: 128, teeth: 20, pitch: 64, depth: 10, spokes: 6, spokePhase: 0.15, spin: 'skills-mid-big', turns: -1.15 },
                { cx: 106, cy: 96, teeth: 14, pitch: 44, depth: 9, spokes: 5, spokePhase: 0.35, spin: 'skills-mid-small', turns: 1.15 * 20 / 14, spinPhase: 12 },
                { cx: 250, cy: 74, teeth: 10, pitch: 32, depth: 7, spokes: 4, spokePhase: 0.5 }
            ]
        });
        buildCircuitPart(mid, {
            name: 'skills-mid-circuit', cls: 'machine-part--hide-mobile', mechanism: 'circuit-node', running: true, f: 0.72,
            top: partTop(scene, 'mid', 0.72), left: '2vw', width: 'clamp(96px, 11vw, 150px)',
            viewBox: '0 0 220 160', variant: 'node', turns: -0.8, phase: 0.2
        });
        buildCircuitPart(near, {
            name: 'skills-near-circuit', mechanism: 'circuit-chip', running: true, f: 0.34,
            top: partTop(scene, 'near', 0.34), left: '-2vw', width: 'clamp(150px, 18vw, 270px)',
            viewBox: '0 0 220 160', variant: 'chip', turns: -1.2
        });
        gearCluster(near, {
            name: 'skills-near-gear', mechanism: 'far-gear', running: true, f: 0.76,
            top: partTop(scene, 'near', 0.76), right: '0vw', width: 'clamp(136px, 15vw, 225px)',
            viewBox: '0 0 220 220',
            gears: [{ cx: 110, cy: 110, teeth: 22, pitch: 78, depth: 12, spokes: 7, spin: 'skills-near-gear', turns: -1.05 }],
            axis: true
        });
        buildRuler(fore, 'left');
        buildRuler(fore, 'right');
        buildCircuitPart(fore, {
            name: 'skills-fore-circuit', cls: 'machine-part--hide-mobile', mechanism: 'foreground-circuit', running: true, f: 0.58,
            top: partTop(scene, 'fore', 0.58), right: '-9vw', width: 'clamp(190px, 24vw, 360px)',
            viewBox: '0 0 220 160', variant: 'chip', turns: -0.5
        });
        gearCluster(fore, {
            name: 'skills-fore-gear', cls: 'machine-part--hide-mobile', mechanism: 'foreground-gear', running: true, f: 0.24,
            top: partTop(scene, 'fore', 0.24), left: '-13vw', width: 'clamp(230px, 31vw, 470px)',
            viewBox: '0 0 360 360',
            gears: [{ cx: 180, cy: 180, teeth: 32, pitch: 148, depth: 20, spokes: 8, spin: 'skills-fore-gear', turns: -0.36 }],
            axis: true
        });
        buildDraftingPart(fore, {
            name: 'skills-fore-registration', mechanism: 'drafting-crosshair', running: false, f: 0.82,
            top: partTop(scene, 'fore', 0.82), right: '1.5vw', width: 'clamp(48px, 5vw, 72px)',
            viewBox: '0 0 160 160', variant: 'crosshair'
        });
    }

    function buildEducationScene(scene) {
        var far = scene.layers.far;
        var mid = scene.layers.mid;
        var near = scene.layers.near;
        var fore = scene.foreLayer;
        buildProtractorPart(far, {
            name: 'edu-far-protractor', mechanism: 'protractor', running: false, f: 0.28,
            top: partTop(scene, 'far', 0.28), left: '-1vw', width: 'clamp(82px, 10vw, 132px)',
            viewBox: '0 0 220 160'
        });
        buildDraftingPart(far, {
            name: 'edu-far-crosshair', cls: 'machine-part--hide-mobile', mechanism: 'drafting-crosshair', running: false, f: 0.72,
            top: partTop(scene, 'far', 0.72), right: '5vw', width: 'clamp(68px, 8vw, 108px)',
            viewBox: '0 0 160 160', variant: 'crosshair'
        });
        buildProtractorPart(mid, {
            name: 'edu-mid-protractor', cls: 'machine-part--hide-mobile', mechanism: 'protractor', running: false, f: 0.36,
            top: partTop(scene, 'mid', 0.36), right: '0vw', width: 'clamp(120px, 14vw, 200px)',
            viewBox: '0 0 220 160'
        });
        buildSpringPart(mid, {
            name: 'edu-mid-spring', mechanism: 'spring', running: false, f: 0.76,
            top: partTop(scene, 'mid', 0.76), left: '1vw', width: 'clamp(78px, 9vw, 132px)',
            viewBox: '0 0 120 240', coils: 9
        });
        buildLinkagePart(near, {
            name: 'edu-near-linkage', cls: 'machine-part--hide-mobile', mechanism: 'linkage-arm-idle', running: false, f: 0.42,
            top: partTop(scene, 'near', 0.42), left: '-1vw', width: 'clamp(136px, 15vw, 225px)',
            viewBox: '0 0 240 230', turns: 1.0, phase: 0.3
        });
        buildDraftingPart(near, {
            name: 'edu-near-dimension', mechanism: 'drafting-dimension', running: false, f: 0.78,
            top: partTop(scene, 'near', 0.78), right: '0vw', width: 'clamp(136px, 16vw, 240px)',
            viewBox: '0 0 200 120', variant: 'dimension'
        });
        buildRuler(fore, 'left');
        buildRuler(fore, 'right');
        buildProtractorPart(fore, {
            name: 'edu-fore-protractor', cls: 'machine-part--hide-mobile', mechanism: 'foreground-protractor', running: false, f: 0.52,
            top: partTop(scene, 'fore', 0.52), left: '-8vw', width: 'clamp(200px, 25vw, 380px)',
            viewBox: '0 0 220 160'
        });
        buildDraftingPart(fore, {
            name: 'edu-fore-registration', mechanism: 'drafting-crosshair', running: false, f: 0.26,
            top: partTop(scene, 'fore', 0.26), right: '1.5vw', width: 'clamp(48px, 5vw, 72px)',
            viewBox: '0 0 160 160', variant: 'crosshair'
        });
    }

    function buildExperienceScene(scene) {
        var far = scene.layers.far;
        var mid = scene.layers.mid;
        var near = scene.layers.near;
        var fore = scene.foreLayer;
        buildBeltPart(far, {
            name: 'exp-far-belt', mechanism: 'belt-schematic', running: false, f: 0.24,
            top: partTop(scene, 'far', 0.24), left: '0vw', width: 'clamp(96px, 11vw, 155px)',
            viewBox: '0 0 250 130', turns: 1.2, phase: 0
        });
        buildDraftingPart(far, {
            name: 'exp-far-hatch', cls: 'machine-part--hide-mobile', mechanism: 'drafting-hatch', running: false, f: 0.7,
            top: partTop(scene, 'far', 0.7), right: '3vw', width: 'clamp(80px, 9vw, 118px)',
            viewBox: '0 0 200 140', variant: 'hatch'
        });
        buildPistonPart(mid, {
            name: 'exp-mid-piston', mechanism: 'slider-crank-piston', running: true, f: 0.3,
            top: partTop(scene, 'mid', 0.3), left: '-2vw', width: 'clamp(105px, 12vw, 172px)',
            viewBox: '0 0 240 270', turns: 1.7, phase: 0.1
        });
        buildBeltPart(mid, {
            name: 'exp-mid-belt', cls: 'machine-part--hide-mobile', mechanism: 'belt-drive', running: true, f: 0.74,
            top: partTop(scene, 'mid', 0.74), right: '-1vw', width: 'clamp(132px, 15vw, 220px)',
            viewBox: '0 0 250 130', turns: 1.35, phase: 0.2
        });
        buildLinkagePart(near, {
            name: 'exp-near-linkage', mechanism: 'linkage-arm', running: true, f: 0.38,
            top: partTop(scene, 'near', 0.38), right: '-2vw', width: 'clamp(136px, 15vw, 225px)',
            viewBox: '0 0 240 230', turns: 1.15, phase: 0.15
        });
        buildPistonPart(near, {
            name: 'exp-near-piston', cls: 'machine-part--hide-mobile', mechanism: 'piston-schematic', running: false, f: 0.8,
            top: partTop(scene, 'near', 0.8), left: '-1vw', width: 'clamp(140px, 16vw, 240px)',
            viewBox: '0 0 240 270', turns: -1.9, phase: 0.4
        });
        buildRuler(fore, 'left');
        buildRuler(fore, 'right');
        gearCluster(fore, {
            name: 'exp-fore-gear', cls: 'machine-part--hide-mobile', mechanism: 'foreground-gear', running: true, f: 0.48,
            top: partTop(scene, 'fore', 0.48), right: '-13vw', width: 'clamp(230px, 31vw, 470px)',
            viewBox: '0 0 360 360',
            gears: [{ cx: 180, cy: 180, teeth: 34, pitch: 148, depth: 20, spokes: 8, spin: 'exp-fore-gear', turns: 0.42 }],
            axis: true
        });
        buildDraftingPart(fore, {
            name: 'exp-fore-registration', mechanism: 'drafting-crosshair', running: false, f: 0.78,
            top: partTop(scene, 'fore', 0.78), left: '1.5vw', width: 'clamp(48px, 5vw, 72px)',
            viewBox: '0 0 160 160', variant: 'crosshair'
        });
    }

    function buildAwardsScene(scene) {
        var far = scene.layers.far;
        var mid = scene.layers.mid;
        var near = scene.layers.near;
        var fore = scene.foreLayer;
        buildRosettePart(far, {
            name: 'awards-far-rosette', mechanism: 'rosette', running: false, f: 0.28,
            top: partTop(scene, 'far', 0.28), right: '4vw', width: 'clamp(78px, 9vw, 124px)',
            viewBox: '0 0 200 200', petals: 8
        });
        buildDraftingPart(far, {
            name: 'awards-far-hatch', cls: 'machine-part--hide-mobile', mechanism: 'drafting-hatch', running: false, f: 0.72,
            top: partTop(scene, 'far', 0.72), left: '4vw', width: 'clamp(80px, 9vw, 114px)',
            viewBox: '0 0 200 140', variant: 'hatch'
        });
        buildRosettePart(mid, {
            name: 'awards-mid-rosette', cls: 'machine-part--hide-mobile', mechanism: 'rosette', running: false, f: 0.34,
            top: partTop(scene, 'mid', 0.34), left: '0vw', width: 'clamp(116px, 14vw, 196px)',
            viewBox: '0 0 200 200', petals: 10
        });
        buildDraftingPart(mid, {
            name: 'awards-mid-bearing', mechanism: 'drafting-bearing', running: false, f: 0.76,
            top: partTop(scene, 'mid', 0.76), right: '2vw', width: 'clamp(84px, 9vw, 124px)',
            viewBox: '0 0 180 140', variant: 'bearing'
        });
        gearCluster(near, {
            name: 'awards-near-gear', mechanism: 'far-gear', running: true, f: 0.4,
            top: partTop(scene, 'near', 0.4), left: '-1vw', width: 'clamp(136px, 15vw, 225px)',
            viewBox: '0 0 220 220',
            gears: [{ cx: 110, cy: 110, teeth: 22, pitch: 78, depth: 12, spokes: 7, spin: 'awards-near-gear', turns: 0.7 }],
            axis: true
        });
        buildRosettePart(near, {
            name: 'awards-near-rosette', cls: 'machine-part--hide-mobile', mechanism: 'rosette-schematic', running: false, f: 0.78,
            top: partTop(scene, 'near', 0.78), right: '0vw', width: 'clamp(140px, 16vw, 240px)',
            viewBox: '0 0 200 200', petals: 12
        });
        buildRuler(fore, 'left');
        buildRuler(fore, 'right');
        gearCluster(fore, {
            name: 'awards-fore-gear', cls: 'machine-part--hide-mobile', mechanism: 'foreground-gear-idle', running: false, f: 0.52,
            top: partTop(scene, 'fore', 0.52), left: '-13vw', width: 'clamp(230px, 31vw, 470px)',
            viewBox: '0 0 360 360',
            gears: [{ cx: 180, cy: 180, teeth: 34, pitch: 148, depth: 20, spokes: 8 }],
            axis: true
        });
        buildDraftingPart(fore, {
            name: 'awards-fore-registration', mechanism: 'drafting-crosshair', running: false, f: 0.24,
            top: partTop(scene, 'fore', 0.24), right: '1.5vw', width: 'clamp(48px, 5vw, 72px)',
            viewBox: '0 0 160 160', variant: 'crosshair'
        });
    }

    function buildContactScene(scene) {
        var far = scene.layers.far;
        var mid = scene.layers.mid;
        var near = scene.layers.near;
        var fore = scene.foreLayer;
        buildCircuitPart(far, {
            name: 'contact-far-circuit', mechanism: 'circuit-node', running: true, f: 0.3,
            top: partTop(scene, 'far', 0.3), left: '1vw', width: 'clamp(94px, 11vw, 146px)',
            viewBox: '0 0 220 160', variant: 'node', turns: 0.8
        });
        buildDraftingPart(far, {
            name: 'contact-far-schematic', cls: 'machine-part--hide-mobile', mechanism: 'schematic', running: false, f: 0.72,
            top: partTop(scene, 'far', 0.72), right: '6vw', width: 'clamp(78px, 9vw, 116px)',
            viewBox: '0 0 190 150', variant: 'schematic'
        });
        buildPulleyPart(mid, {
            name: 'contact-mid-pulley', mechanism: 'pulley-block', running: true, f: 0.34,
            top: partTop(scene, 'mid', 0.34), right: '0vw', width: 'clamp(96px, 11vw, 160px)',
            viewBox: '0 0 200 240', turns: 1.1, phase: 0.1
        });
        buildCircuitPart(mid, {
            name: 'contact-mid-circuit', cls: 'machine-part--hide-mobile', mechanism: 'circuit', running: true, f: 0.76,
            top: partTop(scene, 'mid', 0.76), left: '2vw', width: 'clamp(96px, 11vw, 150px)',
            viewBox: '0 0 220 160', variant: 'chip', turns: 0.9
        });
        buildBeltPart(near, {
            name: 'contact-near-belt', mechanism: 'belt-drive', running: true, f: 0.42,
            top: partTop(scene, 'near', 0.42), left: '-2vw', width: 'clamp(155px, 18vw, 275px)',
            viewBox: '0 0 250 130', turns: -1.3, phase: 0.15
        });
        buildPulleyPart(near, {
            name: 'contact-near-pulley', cls: 'machine-part--hide-mobile', mechanism: 'pulley-schematic', running: false, f: 0.8,
            top: partTop(scene, 'near', 0.8), right: '0vw', width: 'clamp(130px, 15vw, 220px)',
            viewBox: '0 0 200 240', turns: 1.2, phase: 0.3
        });
        buildRuler(fore, 'left');
        buildRuler(fore, 'right');
        gearCluster(fore, {
            name: 'contact-fore-gear', cls: 'machine-part--hide-mobile', mechanism: 'foreground-gear', running: true, f: 0.5,
            top: partTop(scene, 'fore', 0.5), right: '-12vw', width: 'clamp(230px, 31vw, 470px)',
            viewBox: '0 0 360 360',
            gears: [{ cx: 180, cy: 180, teeth: 32, pitch: 148, depth: 20, spokes: 8, spin: 'contact-fore-gear', turns: 0.36 }],
            axis: true
        });
        buildDraftingPart(fore, {
            name: 'contact-fore-registration', mechanism: 'drafting-crosshair', running: false, f: 0.22,
            top: partTop(scene, 'fore', 0.22), left: '1.5vw', width: 'clamp(48px, 5vw, 72px)',
            viewBox: '0 0 160 160', variant: 'crosshair'
        });
    }

    function buildDefaultScene(scene) {
        var far = scene.layers.far;
        var mid = scene.layers.mid;
        var near = scene.layers.near;
        var fore = scene.foreLayer;
        gearCluster(far, {
            name: 'default-far-gear', mechanism: 'far-gear', running: true, f: 0.3,
            top: partTop(scene, 'far', 0.3), left: '-1.5vw', width: 'clamp(72px, 9vw, 118px)',
            viewBox: '0 0 220 220',
            gears: [{ cx: 110, cy: 110, teeth: 18, pitch: 78, depth: 11, spokes: 6, spin: 'default-far-gear', turns: 0.55 }]
        });
        buildDraftingPart(far, {
            name: 'default-far-schematic', cls: 'machine-part--hide-mobile', mechanism: 'schematic', running: false, f: 0.75,
            top: partTop(scene, 'far', 0.75), right: '5vw', width: 'clamp(80px, 9vw, 120px)',
            viewBox: '0 0 190 150', variant: 'schematic'
        });
        buildCamPart(mid, {
            name: 'default-mid-cam', mechanism: 'cam-follower', running: true, f: 0.34,
            top: partTop(scene, 'mid', 0.34), right: '0vw', width: 'clamp(112px, 13vw, 185px)',
            viewBox: '0 0 220 290', turns: 1.1, phase: 0
        });
        buildBeltPart(mid, {
            name: 'default-mid-belt', cls: 'machine-part--hide-mobile', mechanism: 'belt-schematic', running: false, f: 0.76,
            top: partTop(scene, 'mid', 0.76), left: '-2vw', width: 'clamp(132px, 15vw, 220px)',
            viewBox: '0 0 250 130', turns: 1.3, phase: 0
        });
        gearCluster(near, {
            name: 'default-near-pair', mechanism: 'running-gear-pair', running: true, f: 0.38,
            top: partTop(scene, 'near', 0.38), left: '-4vw', width: 'clamp(168px, 21vw, 315px)',
            viewBox: '0 0 260 250',
            gears: [
                { cx: 96, cy: 152, teeth: 26, pitch: 74, depth: 11, spokes: 6, spokePhase: 0.2, spin: 'default-near-big', turns: 1.5 },
                { cx: 192, cy: 86, teeth: 15, pitch: 42, depth: 9, spokes: 5, spokePhase: 0.4, spin: 'default-near-small', turns: -1.5 * 26 / 15, spinPhase: 14 }
            ],
            axis: true
        });
        buildPistonPart(near, {
            name: 'default-near-piston', cls: 'machine-part--hide-mobile', mechanism: 'slider-crank-piston', running: true, f: 0.8,
            top: partTop(scene, 'near', 0.8), right: '-2vw', width: 'clamp(142px, 16vw, 240px)',
            viewBox: '0 0 240 270', turns: 2.0, phase: 0.1
        });
        buildRuler(fore, 'left');
        buildRuler(fore, 'right');
        gearCluster(fore, {
            name: 'default-fore-gear', cls: 'machine-part--hide-mobile', mechanism: 'foreground-gear', running: true, f: 0.5,
            top: partTop(scene, 'fore', 0.5), right: '-12vw', width: 'clamp(230px, 31vw, 470px)',
            viewBox: '0 0 360 360',
            gears: [{ cx: 180, cy: 180, teeth: 34, pitch: 148, depth: 20, spokes: 8, spin: 'default-fore-gear', turns: 0.4 }],
            axis: true
        });
        buildDraftingPart(fore, {
            name: 'default-fore-registration', mechanism: 'drafting-crosshair', running: false, f: 0.2,
            top: partTop(scene, 'fore', 0.2), left: '1.5vw', width: 'clamp(48px, 5vw, 72px)',
            viewBox: '0 0 160 160', variant: 'crosshair'
        });
    }

    var SCENE_BUILDERS = {
        hero: buildHeroScene,
        about: buildAboutScene,
        skills: buildSkillsScene,
        education: buildEducationScene,
        experience: buildExperienceScene,
        awards: buildAwardsScene,
        contact: buildContactScene,
        default: buildDefaultScene
    };

    function buildSceneParts(scene) {
        var builder = SCENE_BUILDERS[scene.id] || SCENE_BUILDERS.default;
        currentUpdates = scene.updates;
        builder(scene);
        currentUpdates = [];
    }

    function createScenes() {
        var initialAnchors = sections.map(function (section) { return sectionProgressAnchor(section); });
        if (sections.length) {
            sections.forEach(function (section, idx) {
                var id = section.dataset.scene || section.id || ('section-' + (idx + 1));
                var index = section.dataset.sceneIndex || String(idx + 1).padStart(2, '0');
                var label = section.dataset.sceneLabel || id;
                var scene = createScene({
                    id: id,
                    index: index,
                    label: label,
                    section: section,
                    isLast: idx === sections.length - 1
                });
                scene.pAnchor = initialAnchors[idx];
                buildSceneParts(scene);
                scenes.push(scene);
            });
        } else {
            var fallback = createScene({ id: 'default', index: '00', label: 'Page', section: null, isLast: false });
            fallback.pAnchor = 0.5;
            buildSceneParts(fallback);
            scenes.push(fallback);
        }
        bg.dataset.machine = 'ready';
        bg.dataset.sceneCount = String(scenes.length);
        bg.dataset.scenes = scenes.map(function (s) { return s.id; }).join(',');
    }

    function measureLayout() {
        var y = currentScrollY();
        viewportWidth = window.innerWidth || 1;
        viewportHeight = window.innerHeight || 1;
        docHeight = document.documentElement.scrollHeight;
        maxScroll = Math.max(0, docHeight - viewportHeight);
        for (var i = 0; i < scenes.length; i++) {
            var scene = scenes[i];
            if (scene.section) {
                var rect = scene.section.getBoundingClientRect();
                scene.top = rect.top + y;
                scene.height = rect.height;
                scene.bottom = scene.top + rect.height;
                var center = scene.top + rect.height / 2;
                scene.pAnchor = maxScroll > 0 ? clamp((center - viewportHeight / 2) / maxScroll) : 0;
            } else {
                scene.top = 0;
                scene.height = docHeight;
                scene.bottom = docHeight;
                scene.pAnchor = 0.5;
            }
        }
    }

    function layoutScenes() {
        scenes.forEach(function (scene) {
            var i;
            var parts = scene.el.querySelectorAll('.machine-part[data-f]');
            for (i = 0; i < parts.length; i++) {
                var part = parts[i];
                var f = parseFloat(part.dataset.f);
                var layerName = part.dataset.layer;
                part.style.top = ((f * 100) + (LAYER_TRAVEL[layerName] || 0) * scene.pAnchor).toFixed(1) + 'vh';
            }
            var foreParts = scene.fgEl.querySelectorAll('.machine-part[data-f]');
            for (i = 0; i < foreParts.length; i++) {
                var forePart = foreParts[i];
                var foreF = parseFloat(forePart.dataset.f);
                forePart.style.top = ((foreF * 100) + LAYER_TRAVEL.fore * scene.pAnchor).toFixed(1) + 'vh';
            }
        });
    }

    function setData(el, key, value) {
        if (el.dataset[key] !== value) el.dataset[key] = value;
    }

    function setLayerTranslate(layer, px) {
        if (!layer) return;
        var value = px.toFixed(2);
        if (layer._translate === value) return;
        layer._translate = value;
        layer.style.transform = 'translate3d(0, ' + value + 'px, 0)';
    }

    function setGlow(el, x, y, keyX, keyY) {
        if (!el) return;
        var tx = x.toFixed(2), ty = y.toFixed(2);
        if (el._tx === tx && el._ty === ty) return;
        el._tx = tx;
        el._ty = ty;
        el.style.transform = 'translate3d(' + tx + 'px, ' + ty + 'px, 0)';
    }

    function updateGlows(progress) {
        setGlow(glowA, -0.10 * viewportWidth * progress, 0.18 * viewportHeight * progress);
        setGlow(glowB, 0.12 * viewportWidth * progress, -0.16 * viewportHeight * progress);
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

    function updateScenes(y) {
        var vh = viewportHeight;
        var probe = vh * 0.55;
        var active = null;
        var activeDist = Infinity;
        var visibleScenes = [];
        scenes.forEach(function (scene) {
            var visible = true;
            var topVp = 0;
            var bottomVp = vh;
            if (scene.section) {
                topVp = scene.top - y;
                bottomVp = scene.bottom - y;
                visible = bottomVp > 0 && topVp < vh;
                if (visible) {
                    if (topVp <= probe + 1 && bottomVp > probe) {
                        active = scene;
                        activeDist = 0;
                    } else if (activeDist > 0) {
                        var center = (topVp + bottomVp) / 2;
                        var dist = Math.abs(center - probe);
                        if (dist < activeDist) {
                            active = scene;
                            activeDist = dist;
                        }
                    }
                }
            } else if (!active) {
                active = scene;
                activeDist = 0;
            }
            scene.visible = visible;
            if (visible) visibleScenes.push(scene);
            var topClip = Math.max(0, Math.min(vh, topVp));
            var bottomClip = Math.max(0, Math.min(vh, vh - bottomVp));
            var topPx = topClip.toFixed(2) + 'px';
            var bottomPx = bottomClip.toFixed(2) + 'px';
            setData(scene.el, 'clipTop', topPx);
            setData(scene.el, 'clipBottom', bottomPx);
            setData(scene.el, 'visible', visible ? 'true' : 'false');
            setData(scene.fgEl, 'clipTop', topPx);
            setData(scene.fgEl, 'clipBottom', bottomPx);
            setData(scene.fgEl, 'visible', visible ? 'true' : 'false');
        });
        if (!active && scenes.length) active = scenes[scenes.length - 1];
        if (active !== activeScene) {
            activeScene = active;
            scenes.forEach(function (scene) {
                var on = scene === active;
                setData(scene.el, 'active', on ? 'true' : 'false');
                setData(scene.fgEl, 'active', on ? 'true' : 'false');
                if (scene.section) setData(scene.section, 'sceneActive', on ? 'true' : 'false');
            });
        }
        if (active) {
            setData(bg, 'scene', active.id);
            setData(bg, 'sceneIndex', active.index);
            setData(bg, 'sceneLabel', active.label);
            setData(root, 'scene', active.id);
        }
        return visibleScenes;
    }

    function updateSceneParallax(scene, progress) {
        var base = -viewportHeight * progress / 100;
        setLayerTranslate(scene.layers.far, base * LAYER_TRAVEL.far);
        setLayerTranslate(scene.layers.mid, base * LAYER_TRAVEL.mid);
        setLayerTranslate(scene.layers.near, base * LAYER_TRAVEL.near);
        setLayerTranslate(scene.foreLayer, base * LAYER_TRAVEL.fore);
    }

    function updateMachine(scene, progress) {
        var updates = scene.updates;
        for (var i = 0; i < updates.length; i++) updates[i](progress);
    }

    function updateParData(progress) {
        var base = -viewportHeight * progress / 100;
        bg.dataset.parFar = (base * LAYER_TRAVEL.far).toFixed(2);
        bg.dataset.parMid = (base * LAYER_TRAVEL.mid).toFixed(2);
        bg.dataset.parNear = (base * LAYER_TRAVEL.near).toFixed(2);
        bg.dataset.parFore = (base * LAYER_TRAVEL.fore).toFixed(2);
    }

    function clearSceneStaticVars() {
        scenes.forEach(function (scene) {
            LAYERS.forEach(function (layer) {
                scene.el.style.removeProperty('--scene-par-' + layer.name);
                scene.fgEl.style.removeProperty('--scene-par-' + layer.name);
            });
        });
    }

    function applyStaticFrame() {
        var y = currentScrollY();
        var progress = progressFor(y);
        var staticP = 0.30;
        updateForeground(progress);
        updateGlows(staticP);
        updateParData(staticP);
        bg.dataset.bgP = staticP.toFixed(3);
        bg.dataset.scrollProgress = '0.300';
        root.dataset.scrollProgress = progress.toFixed(4);
        scenes.forEach(function (scene) {
            var p = scene.pAnchor;
            var base = -viewportHeight * p / 100;
            var far = base * LAYER_TRAVEL.far;
            var mid = base * LAYER_TRAVEL.mid;
            var near = base * LAYER_TRAVEL.near;
            var fore = base * LAYER_TRAVEL.fore;
            setLayerTranslate(scene.layers.far, far);
            setLayerTranslate(scene.layers.mid, mid);
            setLayerTranslate(scene.layers.near, near);
            setLayerTranslate(scene.foreLayer, fore);
            scene.el.style.setProperty('--scene-par-far', far.toFixed(2) + 'px');
            scene.el.style.setProperty('--scene-par-mid', mid.toFixed(2) + 'px');
            scene.el.style.setProperty('--scene-par-near', near.toFixed(2) + 'px');
            scene.fgEl.style.setProperty('--scene-par-fore', fore.toFixed(2) + 'px');
            var updates = scene.updates;
            for (var i = 0; i < updates.length; i++) updates[i](p);
        });
        updateScenes(y);
        bg.dataset.bgState = hidden ? 'hidden' : 'static';
    }

    function update(y) {
        if (hidden) return;
        if (typeof y !== 'number') y = currentScrollY();
        var progress = progressFor(y);
        updateForeground(progress);
        bg.dataset.scrollProgress = progress.toFixed(3);
        root.dataset.scrollProgress = progress.toFixed(4);
        if (reduced) {
            updateScenes(y);
            bg.dataset.bgState = 'static';
            return;
        }
        var visible = updateScenes(y);
        updateGlows(progress);
        updateParData(progress);
        bg.dataset.bgP = progress.toFixed(3);
        for (var i = 0; i < visible.length; i++) {
            updateSceneParallax(visible[i], progress);
            updateMachine(visible[i], progress);
        }
        bg.dataset.bgState = hidden ? 'hidden' : 'running';
    }

    function onScroll() {
        if (hidden) return;
        update();
    }

    function refreshLayout() {
        measureLayout();
        layoutScenes();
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
        scenes.forEach(function (scene) {
            if (scene.section) resizeObserver.observe(scene.section);
        });
    }
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { refreshLayout(); });
    }

    function onMotionChange() {
        reduced = motionQuery.matches;
        root.dataset.motion = reduced ? 'reduced' : 'animated';
        if (reduced) {
            clearSceneStaticVars();
            applyStaticFrame();
        } else {
            clearSceneStaticVars();
            update();
        }
    }
    if (motionQuery) {
        if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
        else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
    }

    createScenes();
    measureLayout();
    layoutScenes();
    root.dataset.motion = reduced ? 'reduced' : 'animated';
    updateForeground(progressFor(currentScrollY()));
    if (reduced) {
        applyStaticFrame();
    } else {
        update();
        updateForeground(progressFor(currentScrollY()));
    }
})();
