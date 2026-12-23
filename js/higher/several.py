# Functions of several variables: surfaces, partial derivatives and the gradient, limits, extrema,
# Lagrange multipliers and double integrals. It uses calculus.py, which is loaded before it.

def names_of(q):
    return tuple(q['vars'])

def fast(f, names):
    """The function in ordinary decimal numbers. It gives None where there is no value."""
    g = lambdify(names, f, 'math')
    def value(*at):
        try:
            v = g(*at)
        except Exception:
            return None
        return float(v) if isinstance(v, (int, float)) and math.isfinite(v) else None
    return value

def spread(f, names):
    """Numbers in place of all other letters, for checking only."""
    letters = sorted(f.free_symbols - set(names), key=str)
    return {s: Rational(13 + 4 * i, 10) for i, s in enumerate(letters)}

def row_tex(values):
    return r'\left(%s\right)' % r';\; '.join(tex(v) for v in values)

def partial_name(*by):
    if len(by) == 1:
        return r'\frac{\partial f}{\partial %s}' % tex(by[0])
    if len(set(by)) == 1:
        return r'\frac{\partial^{%d} f}{\partial %s^{%d}}' % (len(by), tex(by[0]), len(by))
    return r'\frac{\partial^{%d} f}{%s}' % (len(by), r'\,'.join(r'\partial %s' % tex(v) for v in by))

# Places for checking, away from special values.
PLACES = [(0.37, 0.71, 1.13), (1.43, -0.59, 0.31), (-0.83, 1.21, -0.47), (2.17, 1.67, 0.89), (-1.31, -2.03, 1.77), (0.13, -0.29, 0.53), (3.1, 0.23, -1.9), (0.61, 2.9, 2.3)]

def check_partials(f, names, grads):
    """Compares the derivatives with differences of values. True, or None when there is nowhere to compare."""
    put = spread(f, names)
    g = lambdify(names, f.subs(put), 'mpmath')
    seen = 0
    with mpmath.workdps(40):
        for i, d in enumerate(grads):
            h = lambdify(names, d.subs(put), 'mpmath')
            for place in PLACES:
                at = [mpmath.mpf(str(v)) for v in place[:len(names)]]
                step = mpmath.mpf(10) ** -12
                try:
                    up, down = list(at), list(at)
                    up[i] += step
                    down[i] -= step
                    there, here = (g(*up) - g(*down)) / (2 * step), h(*at)
                    if any(abs(mpmath.im(v)) > 1e-20 or not mpmath.isfinite(v) for v in (there, here)):
                        continue
                except Exception:
                    continue
                if abs(there - here) > mpmath.mpf(10) ** -9 * max(1, abs(here)):
                    raise Trouble('notSure')
                seen += 1
    return True if seen >= 2 * len(grads) else None

def smooth_at(f, names, at, grad):
    """Whether f really is close to its tangent plane near this place, seen with numbers in many directions."""
    g = lambdify(names, f, 'mpmath')
    with mpmath.workdps(40):
        a = [mpmath.mpf(N(v, 40)) for v in at]
        d = [mpmath.mpf(N(v, 40)) for v in grad]
        try:
            base = g(*a)
            for k in range(16):
                way = [mpmath.cos(k * mpmath.pi / 8 + 0.1), mpmath.sin(k * mpmath.pi / 8 + 0.1), mpmath.mpf(((k * 7) % 5 - 2)) / 3][:len(a)]
                far = []
                for h in (mpmath.mpf(10) ** -6, mpmath.mpf(10) ** -10):
                    v = g(*[p + h * w for p, w in zip(a, way)])
                    if abs(mpmath.im(v)) > 1e-25:
                        return False
                    far.append(abs((mpmath.re(v) - base) / h - sum(x * w for x, w in zip(d, way))))
                if far[1] > 1e-4 * max(1, *[abs(x) for x in d]):
                    return False
        except Exception:
            return False
    return True

def clean(v, names):
    """A derivative without fractions inside fractions."""
    v = neat(v)
    if v.is_rational_function(*names):
        w = factor(cancel(together(v)))
        return v if v.is_polynomial(*names) or size(v) <= size(w) and not any(fraction(p)[1] != 1 for p in fraction(v)[1].args) else w
    return v

def bare(v):
    """What has to be zero for v to be zero: no lower part, no factors such as eˣ."""
    top = fraction(together(v))[0]
    return top if top == 0 else Mul(*[k for k in Mul.make_args(factor(top)) if not isinstance(k, exp) and not k.is_number and not (k.is_Pow and k.base.is_positive)])

def drawn(f, names):
    """The function for the pictures: written with x and y, or None when there is no picture."""
    if len(names) != 2 or f.free_symbols - set(names):
        return None
    x, y = Symbol('x', real=True), Symbol('y', real=True)
    return typed(f.subs(dict(zip(names, (x, y))), simultaneous=True))

# ---------- the surface itself ----------
def shape_of(f, x, y):
    """The name of a surface z = f(x, y) that has one, as a word of the board."""
    v = expand(f)
    if not v.has(x) and not v.has(y):
        return 'shapePlane'
    if v.is_polynomial(x, y):
        p = Poly(v, x, y)
        if p.total_degree() == 1:
            return 'shapePlane'
        if p.total_degree() == 2:
            a, b, c = p.coeff_monomial(x ** 2), p.coeff_monomial(x * y), p.coeff_monomial(y ** 2)
            d = 4 * a * c - b ** 2
            if d.is_positive:
                return 'shapeBowl'
            if d.is_negative:
                return 'shapeSaddle'
            # A parabola moved along a line, unless the straight part leans the other way.
            return 'shapeValley'
        return None
    if f.is_Pow and f.exp == Rational(1, 2) and f.base.is_polynomial(x, y):
        p = Poly(expand(f.base), x, y)
        if p.total_degree() == 2:
            a, b, c = p.coeff_monomial(x ** 2), p.coeff_monomial(x * y), p.coeff_monomial(y ** 2)
            H = Matrix([[a, b / 2], [b / 2, c]])
            if (4 * a * c - b ** 2).is_positive:
                # The value in the middle decides between a cone and a hyperboloid.
                g = Matrix([p.coeff_monomial(x), p.coeff_monomial(y)])
                middle = simplify(p.coeff_monomial(1) - (g.T * H.inv() * g)[0] / 4)
                if a.is_positive:
                    return 'shapeCone' if middle == 0 else 'shapeHyperboloid2' if middle.is_positive else 'shapeHyperboloid1'
                if a.is_negative and middle.is_positive:
                    return 'shapeSphere' if b == 0 and a == c == -1 else 'shapeEllipsoid'
    return None

def surface(q):
    if 'g' in q:
        return surface_by_equation(q)
    names = names_of(q)
    if len(names) != 2:
        raise Trouble('twoLetters')
    v = [symbol(n, names) for n in names]
    f = build(q['f'], names)
    if f.free_symbols - set(v):
        raise Trouble('surfaceLetters')
    if f.has(I, zoo, nan, oo):
        raise Trouble('notClear')
    g = fast(f, v)
    if not any(g(*place[:2]) is not None for place in PLACES) and not any(g(i / 7 + 0.01, j / 7 + 0.02) is not None for i in range(-30, 31, 3) for j in range(-30, 31, 3)):
        raise Trouble('nothingToDraw')
    notes, word = [], shape_of(f, *v)
    if word:
        notes.append([word, ''])
    if v[0] in f.free_symbols and v[1] in f.free_symbols:
        t = Dummy('t', positive=True)
        a = Dummy('a', real=True)
        turned = limited(2, lambda: simplify(f.subs({v[0]: t * cos(a), v[1]: t * sin(a)}, simultaneous=True)))
        if turned is not None and not turned.has(a):
            notes.append(['roundSurface', ''])
    lines = [{'tex': 'z = %s' % tex(f), 'about': None}]
    lines.append({'tex': r'%s = C' % tex(f), 'about': None, 'name': 'levelLines'})
    return {'lines': lines, 'notes': notes, 'steps': [], 'checked': None, 'plot': {'f': drawn(f, v), 'names': list(names)}}

# ---------- a surface given by an equation in x, y and z ----------
def signs_change(F, v):
    """True when the equation F = 0 has points near zero, seen by a change of sign."""
    g = fast(F, v)
    for half in (1.5, 4, 10, 28, 70):
        at = [half * (k + 0.137) / 7 for k in range(-7, 7)]
        for a in at:
            for b in at:
                seen = [w for w in (g(a, b, c) for c in at) if w is not None]
                if seen and min(seen) <= 0 <= max(seen):
                    return True
        for a in at:
            for b in at:
                for row in ([g(c, a, b) for c in at], [g(a, c, b) for c in at]):
                    seen = [w for w in row if w is not None]
                    if seen and min(seen) <= 0 <= max(seen):
                        return True
    return False

def quadric(F, v):
    """The name of a surface of second degree, as a word of the board, and its centre when it has one."""
    if not F.is_polynomial(*v):
        return None, None
    P = Poly(F, *v)
    if P.total_degree() > 2:
        return None, None
    A = Matrix(3, 3, lambda i, j: P.coeff_monomial(v[i] * v[j]) / (1 if i == j else 2))
    b = Matrix([P.coeff_monomial(s) for s in v])
    if A == zeros(3, 3):
        return ('shapePlane', None) if any(b) else (None, None)
    # Turned until no products are left: the numbers on the diagonal and what is left of the straight part.
    own, turned = mpmath.eigsy(mpmath.matrix([[float(N(A[i, j])) for j in range(3)] for i in range(3)]))
    big = max(abs(k) for k in own)
    flat = [abs(k) < 1e-9 * big for k in own]
    c = [float(sum(turned[i, k] * float(N(b[i])) for i in range(3))) for k in range(3)]
    rest = float(N(P.coeff_monomial(1))) - sum(c[k] ** 2 / (4 * own[k]) for k in range(3) if not flat[k])
    scale = max([1e-12, abs(float(N(P.coeff_monomial(1))))] + [abs(c[k] ** 2 / (4 * own[k])) for k in range(3) if not flat[k]])
    zero = abs(rest) < 1e-9 * scale
    lean = any(flat[k] and abs(c[k]) > 1e-9 * max(1e-12, max(map(abs, c))) for k in range(3))
    curved = [own[k] for k in range(3) if not flat[k]]
    if sum(k > 0 for k in curved) * 2 < len(curved):
        curved, rest = [-k for k in curved], -rest
    up, down = sum(k > 0 for k in curved), sum(k < 0 for k in curved)
    even = max(curved) - min(curved) < 1e-9 * big
    if len(curved) == 3:
        centre = [neat(w) for w in A.LUsolve(-b / 2)]
        if down == 0:
            return (None if zero or rest > 0 else 'spaceSphere' if even else 'spaceEllipsoid'), centre
        return 'spaceCone' if zero else 'spaceHyperboloid1' if rest < 0 else 'spaceHyperboloid2', centre
    if len(curved) == 2:
        if lean:
            return 'shapeSaddle' if down else 'shapeBowl', None
        if down:
            return 'spacePlanes' if zero else 'spaceHyperbolicTube', None
        return None if zero or rest > 0 else 'spaceRoundTube' if even else 'spaceTube', None
    return 'shapeValley' if lean else None if zero or rest > 0 else 'spacePlanes', None

def around_axis(F, v, k):
    """The equation with the distance t from an axis in place of the two other letters, or None when it is not round."""
    t, a = Dummy('t', positive=True), Dummy('a', real=True)
    i, j = [n for n in range(3) if n != k]
    if not F.has(v[i]) or not F.has(v[j]):
        return None
    turned = limited(2, lambda: simplify(F.subs({v[i]: t * cos(a), v[j]: t * sin(a)}, simultaneous=True)))
    return None if turned is None or turned.has(a) else (t, turned)

def torus_sizes(t, G, s):
    """(R, r, height) when (t - R)² + (s - height)² = r² is the equation, else None."""
    G = expand(G)
    if not G.is_polynomial(t, s):
        return None
    P = Poly(G, t, s)
    m = P.coeff_monomial(t ** 2)
    if P.total_degree() != 2 or m == 0 or P.coeff_monomial(s ** 2) != m or P.coeff_monomial(t * s) != 0:
        return None
    R, h = -P.coeff_monomial(t) / (2 * m), -P.coeff_monomial(s) / (2 * m)
    r = neat(sqrt(R ** 2 + h ** 2 - P.coeff_monomial(1) / m))
    return (neat(R), r, neat(h)) if R.is_positive and r.is_positive else None

def surface_by_equation(q):
    names = ('x', 'y', 'z')
    v = [symbol(n, names) for n in names]
    left, right = build(q['f'], names), build(q['g'], names)
    F = expand(left - right) if (left - right).is_polynomial(*v) else left - right
    if F.free_symbols - set(v):
        raise Trouble('onlyThree')
    if F.has(I, zoo, nan, oo):
        raise Trouble('notClear')
    if not F.free_symbols or not signs_change(F, v):
        raise Trouble('nothingInSpace')
    word, centre = quadric(F, v)
    notes, lines = [], [{'tex': '%s = %s' % (tex(left), tex(right)), 'about': None}]
    round_ = [around_axis(F, v, k) if word not in ('spaceSphere', 'shapePlane', 'spacePlanes') else None for k in range(3)]
    if word == 'spaceSphere':
        r = neat(sqrt(-F.subs(dict(zip(v, centre)), simultaneous=True) / Poly(F, *v).coeff_monomial(v[0] ** 2)))
        lines.append({'tex': r'C%s,\quad r = %s' % (row_tex(centre), tex(r)), 'about': None, 'name': 'centreRadius'})
    elif centre and any(centre) and word:
        lines.append({'tex': 'C%s' % row_tex(centre), 'about': None, 'name': 'centreIs'})
    for k, found in enumerate(round_):
        sizes = found and torus_sizes(*found, v[k])
        if found and not sizes and found[1].is_polynomial(found[0], v[k]):
            # A torus without the root: (x² + y² + z² + R² - r²)² = 4R²(x² + y²).
            half = limited(2, lambda: solve(found[1], v[k])) or []
            sizes = next((torus_sizes(found[0], v[k] ** 2 - expand(w ** 2), v[k]) for w in half if len(half) == 2 and simplify(half[0] + half[1]) == 0), None)
        if sizes:
            word = 'spaceTorus'
            lines.append({'tex': r'R = %s,\quad r = %s' % (tex(sizes[0]), tex(sizes[1])), 'about': None, 'name': 'torusSizes'})
    if word:
        notes.append([word, ''])
    for k, found in enumerate(round_):
        if found:
            notes.append([['roundX', 'roundY', 'roundSurface'][k], ''])
    # Solved for z, and tried with numbers.
    if F.has(v[2]) and left != v[2] and not any(F.has(k) for k in (sin, cos, tan, cot)):
        found = limited(3, lambda: solve(F, v[2]))
        good = [w for w in found or [] if not w.has(I) and size(w) < 60]
        if found and len(good) == len(found) <= 2:
            G, tried = fast(F, v), 0
            for w in good:
                h = fast(w, v[:2])
                for x, y in [(i / 3 + 0.05, j / 3 + 0.02) for i in range(-24, 25, 3) for j in range(-24, 25, 3)]:
                    z = h(x, y)
                    value = z is not None and G(x, y, z)
                    if z is None or value is None:
                        continue
                    if abs(value) > 1e-6 * max(1, x * x + y * y + z * z) ** 2:
                        tried = -10 ** 6
                    tried += 1
            if tried > 0:
                lines += [{'tex': 'z = %s' % tex(w), 'about': None, 'name': 'solvedForZ'} for w in good]
    return {'lines': lines, 'notes': notes, 'steps': [], 'checked': None, 'plot': {'equation': True, 'names': list(names)}}

# ---------- partial derivatives, gradient, tangent plane ----------
def partial(q):
    names = names_of(q)
    v = [symbol(n, names) for n in names]
    f = build(q['f'], names)
    if len(v) > 3:
        raise Trouble('threeLetters')
    grads = [clean(diff(f, s), v) for s in v]
    if any(d.has(Derivative, Subs) for d in grads):
        raise Trouble('noDerivative')
    checked = check_partials(f, v, grads)
    lines, notes, steps = [line(partial_name(s), d) for s, d in zip(v, grads)], [], []
    for s, d in zip(v, grads):
        try:
            mine = []
            derivative_steps(f, s, mine)
            if len(mine) > 1 and len(mine) < 14:
                steps.append(['holdOthers', r'%s = \mathrm{const}' % r',\; '.join(tex(o) for o in v if o != s)])
                steps.extend(mine)
                steps.append(['ruleTogether', '%s = %s' % (partial_name(s), tex(d))])
        except Exception:
            pass
    second = {}
    for i, a in enumerate(v):
        for b in v[i:]:
            second[a, b] = clean(diff(grads[i], b), v)
            if size(second[a, b]) < 60 and not second[a, b].has(DiracDelta):
                lines.append(line(partial_name(a, b) if a == b else partial_name(b, a), second[a, b]))
    out = {'lines': lines, 'notes': notes, 'steps': steps, 'checked': checked, 'plot': {'f': drawn(f, v), 'dx': drawn(grads[0], v), 'dy': drawn(grads[1], v), 'names': list(names)} if drawn(f, v) else None}
    if not q.get('at'):
        lines.insert(len(v), {'tex': r'\nabla f = %s' % row_tex(grads), 'about': None, 'name': 'gradient'})
        return out
    at = [build(p, names) for p in q['at']]
    if len(at) != len(v) or any(p.free_symbols & set(v) or not p.is_finite and p.is_finite is not None for p in at):
        raise Trouble('pointSize')
    put = dict(zip(v, at))
    value = neat(f.subs(put, simultaneous=True))
    if value.has(nan, zoo, oo, -oo, I) or value.is_real is False:
        raise Trouble('noValueAt')
    here = [neat(d.subs(put, simultaneous=True)) for d in grads]
    plain = not any(p.free_symbols for p in at) and not f.free_symbols - set(v)
    where = '(%s)' % r';\,'.join(tex(p) for p in at)
    lines.insert(len(v), line('f%s' % where, value))
    k = len(v) + 1
    if any(d.has(nan, zoo, oo, -oo, I) for d in here) or (plain and not smooth_at(f, v, at, here)):
        notes.append(['notSmooth', ''])
        if plain and out['plot']:
            out['plot'].update(at=[float(N(p)) for p in at], value=float(N(value)))
        return out
    lines.insert(k, {'tex': r'\nabla f%s = %s' % (where, row_tex(here)), 'about': None, 'name': 'gradient'})
    long = neat(sqrt(sum(d ** 2 for d in here)))
    lines.insert(k + 1, line(r'\left|\nabla f\right|', long) | {'name': 'steepest'})
    k += 2
    if len(v) == 2:
        z = expand(value + sum(d * (s - p) for d, s, p in zip(here, v, at)))
        lines.insert(k, {'tex': 'z = %s' % tex(z), 'about': None, 'name': 'tangentPlane'})
        lines.insert(k + 1, {'tex': r'\vec{n} = %s' % row_tex(here + [Integer(-1)]), 'about': None, 'name': 'normalVector'})
        steps.append(['tangentPlane', 'z = %s + %s' % (tex(value), ' + '.join(r'%s \cdot %s' % (bracket(d), bracket(s - p) if p != 0 else tex(s)) for d, s, p in zip(here, v, at)))])
        k += 2
    if q.get('way'):
        way = [build(p, names) for p in q['way']]
        if len(way) != len(v) or any(p.free_symbols & set(v) for p in way):
            raise Trouble('pointSize')
        size_ = sqrt(sum(p ** 2 for p in way))
        if size_ == 0:
            raise Trouble('zeroWay')
        along = neat(sum(a * b for a, b in zip(way, here)) / size_)
        lines.insert(k, line(r'\frac{\partial f}{\partial \vec{v}}', along) | {'name': 'directional'})
        steps.append(['directional', r'\frac{\partial f}{\partial \vec{v}} = \frac{\nabla f \cdot \vec{v}}{\left|\vec{v}\right|} = \frac{%s}{%s} = %s' % (' + '.join(r'%s \cdot %s' % (bracket(b), bracket(a)) for a, b in zip(way, here)), tex(size_), tex(along))])
    if all(d == 0 for d in here):
        notes.append(['flatPoint', ''])
    if plain and out['plot']:
        out['plot'].update(at=[float(N(p)) for p in at], value=float(N(value)), way=[float(N(p)) for p in way] if q.get('way') and plain and not any(p.free_symbols for p in way) else None)
    return out

# ---------- limits of two variables ----------
def path_limit(f, t):
    """The limit along a path as t goes to 0 from the right, or None when it cannot be found."""
    try:
        v = limited(3, lambda: limit(simplify(f), t, 0, '+'))
    except Exception:
        return None
    if v is None or v.has(Limit, nan, zoo, AccumulationBounds, t):
        return None
    return neat(v)

def limit_two(q):
    names = names_of(q)
    if len(names) != 2:
        raise Trouble('twoLetters')
    x, y = [symbol(n, names) for n in names]
    f = build(q['f'], names)
    a, b = [build(p, names) for p in q['at']] if q.get('at') and len(q['at']) == 2 else (None, None)
    if a is None or not a.is_finite or not b.is_finite or a.free_symbols or b.free_symbols:
        raise Trouble('pointSize')
    if f.free_symbols - {x, y}:
        raise Trouble('onlyTwo')
    t = Dummy('t', positive=True)
    # Everything is moved so that the point is at zero.
    g = f.subs({x: x + a, y: y + b}, simultaneous=True)
    name = r'\lim_{(%s;\,%s) \to (%s;\,%s)} %s' % (tex(x), tex(y), tex(a), tex(b), bracket(f))
    moved = lambda s, p: s if p == 0 else s - p
    out = lambda lines, notes, steps, value, paths=(): {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True, 'plot': {'f': drawn(f, (x, y)), 'names': list(names), 'at': [float(N(a)), float(N(b))], 'value': None if value is None or not value.is_finite else float(N(value)), 'paths': [{'f': typed(p), 'v': float(N(v)) if v.is_finite else None} for p, v in paths]} if drawn(f, (x, y)) else None}
    # Lines and curves into the point. Two different limits mean that there is none.
    X, Y = Symbol('x', real=True), Symbol('y', real=True)
    ways = [(t, Integer(0)), (Integer(0), t)] + [(t, k * t) for k in (1, -1, 2)] + [(t, t ** 2), (t ** 2, t), (t, t ** 3), (t ** 3, t), (t, t ** 4), (t ** 4, t), (t ** 2, t ** 3), (-t, t), (-t, Integer(0)), (Integer(0), -t), (t, -t ** 2), (-t ** 2, t), (t, t ** 2 - t), (t, t ** 3 - t), (t, t ** 2 + t), (t, t ** 3 + t)]
    found, end = [], time.monotonic() + 5
    for u, w in ways:
        if len(found) > 3 and time.monotonic() > end:
            break
        v = path_limit(g.subs({x: u, y: w}, simultaneous=True), t)
        if v is None:
            continue
        different = [k for k in found if k[2] != v and simplify(k[2] - v) != 0] if v.is_finite else [k for k in found if k[2] != v]
        found.append((u, w, v))
        if different:
            first, second = different[0], found[-1]
            steps, paths = [], []
            for u_, w_, v_ in (first, second):
                if u_.has(t) and (u_ == t or u_ == -t):
                    path, text = r'%s = %s' % (tex(y), tex(expand(w_.subs(t, (x - a) if u_ == t else (a - x)) + b))), 'y' 
                    curve = Y - (w_.subs(t, (X - a) if u_ == t else (a - X)) + b)
                else:
                    path, text = r'%s = %s' % (tex(x), tex(expand(u_.subs(t, (y - b) if w_ == t else (b - y)) + a))) if w_ in (t, -t) else r'%s = %s,\; %s = %s' % (tex(x), tex(u_ + a), tex(y), tex(w_ + b)), 'x'
                    curve = X - (u_.subs(t, (Y - b) if w_ == t else (b - Y)) + a) if w_ in (t, -t) else None
                steps.append(['alongPath', r'%s:\quad f \to %s' % (path, tex(v_))])
                if curve is not None:
                    paths.append((curve, v_))
            return out([{'tex': r'%s \;\nexists' % name, 'about': None}], [['pathsDiffer', '']], steps, None, paths)
    if not found:
        raise Trouble('noExact')
    L = found[0][2]
    # A function without holes near the point has its own value as the limit.
    try:
        own = neat(f.subs({x: a, y: b}, simultaneous=True))
    except Exception:
        own = nan
    if not L.is_finite:
        h = fast(g, (x, y))
        good = all((lambda s: s is not None and (s > 0) == (L == oo) and abs(s) > 1e3)(h(1e-5 * math.cos(k * 0.37), 1e-5 * math.sin(k * 0.37))) for k in range(17))
        if not good:
            raise Trouble('noExact')
        return out([{'tex': '%s = %s' % (name, tex(L)), 'about': None}], [['onlySeen', '']], [], None)
    # How far f can be from L on smaller and smaller circles.
    # Without division by zero and without jumps an elementary function is continuous.
    put = {x: a, y: b}
    tame = not own.has(nan, zoo, oo, -oo) and own.is_real and not f.has(sign, floor, tan, cot, sec, csc, log) and all(simplify(p.base.subs(put)) != 0 for p in f.atoms(Pow) if not p.exp.is_positive) and all((p.base.subs(put)).is_positive for p in f.atoms(Pow) if p.exp.is_Rational and not p.exp.is_Integer)
    with mpmath.workdps(130):
        h, goal, far = lambdify((x, y), g, 'mpmath'), mpmath.mpf(N(L, 130)), []
        for r in () if tame else (2, 4, 6):
            long = mpmath.mpf(10) ** -r
            def away(angle):
                try:
                    v = h(long * mpmath.cos(angle), long * mpmath.sin(angle))
                    return mpmath.mpf(0) if abs(mpmath.im(v)) > 1e-60 or not mpmath.isfinite(v) else abs(mpmath.re(v) - goal)
                except Exception:
                    return mpmath.mpf(0)
            # Angles very close to the axes find narrow curves too, such as y = x⁴.
            angles = [mpmath.pi * k / 60 + mpmath.mpf('0.0137') for k in range(120)]
            most = max(map(away, angles))
            for k in range(4):
                for side in (1, -1):
                    most = max([most] + [away(k * mpmath.pi / 2 + side * mpmath.mpf(10) ** -m) for m in range(1, 6 * r)])
            # The highest places are looked at more closely.
            step = mpmath.pi / 60
            for start in sorted(angles, key=away)[-3:]:
                low, high = start - step, start + step
                for _ in range(45):
                    one, two = low + (high - low) * 0.382, low + (high - low) * 0.618
                    if away(one) < away(two):
                        low = one
                    else:
                        high = two
                most = max(most, away((low + high) / 2))
            far.append(most)
    if far and (far[-1] > 1e-2 or far[-1] > far[0] * 0.5 + mpmath.mpf(10) ** -30):
        raise Trouble('limitUnclear')
    notes, steps = [], []
    defined = not own.has(nan, zoo, oo, -oo) and own.is_real
    if defined and simplify(own - L) == 0:
        notes.append(['continuousTwo', ''])
    else:
        # In polar coordinates the distance may stand in front of something that stays bounded.
        r, phi = Symbol('r', positive=True), Symbol('φ', real=True)
        polar = limited(4, lambda: trigsimp(simplify((g - L).subs({x: r * cos(phi), y: r * sin(phi)}, simultaneous=True))))
        proof = False
        if polar is not None and polar.is_Mul:
            c, rest = polar.as_independent(r, as_Add=False)
            under = fraction(c)[1]
            safe = not c.has(tan, cot, sec, csc) and (not under.has(phi) or limited(2, lambda: solveset(under, phi, Interval(0, 2 * pi)) == S.EmptySet, False))
            if rest.has(r) and not rest.has(phi) and safe and limit(rest, r, 0, '+') == 0:
                proof = True
                steps = [['toPolarLimit', r'%s = r\cos\varphi,\quad %s = r\sin\varphi' % (tex(moved(x, a)), tex(moved(y, b)))], ['boundedTimesSmall', r'\left|f%s\right| = %s \cdot \left|%s\right| \to 0' % ('' if L == 0 else ' - ' + bracket(L), tex(rest), tex(c))]]
        notes.append(['provenPolar', ''] if proof else ['onlySeen', ''])
        if defined:
            notes.append(['notContinuousTwo', r'f(%s;\,%s) = %s' % (tex(a), tex(b), tex(own))])
    return out([line(name, L)], notes, steps, L)

# ---------- extrema ----------
def number_points(grads, names, box, tries=13):
    """Common zeros of all derivatives inside the box, found with numbers from many starting places."""
    n = len(names)
    G = [fast(d, names) for d in grads]
    H = [[fast(diff(d, s), names) for s in names] for d in grads]
    low, high = box
    found = []
    steps = [low + (high - low) * (i + 0.37) / tries for i in range(tries)]
    starts = [(a, b) for a in steps for b in steps] if n == 2 else [(a, b, c) for a in steps[::2] for b in steps[::2] for c in steps[::2]]
    for p in starts:
        p = list(p)
        for turn in range(40):
            g = [k(*p) for k in G]
            h = [[k(*p) for k in r] for r in H]
            if any(k is None for k in g) or any(k is None for r in h for k in r):
                break
            step = solve_small(h, g)
            if step is None:
                break
            long = max(abs(s) for s in step)
            if long > (high - low) / 3:
                step = [s * (high - low) / 3 / long for s in step]
            p = [a - s for a, s in zip(p, step)]
            if long < 1e-13 * max(1, *[abs(a) for a in p]):
                break
        else:
            continue
        g = [k(*p) for k in G]
        if any(k is None or abs(k) > 1e-9 for k in g) or any(a < low - 1e-9 or a > high + 1e-9 for a in p):
            continue
        if all(max(abs(a - b) for a, b in zip(p, o)) > 1e-4 for o in found):
            found.append(p)
        if len(found) > 60:
            break
    return found

def solve_small(M, b):
    """Solves a small system in ordinary numbers. None when it has no single solution."""
    n = len(b)
    A = [list(r) + [v] for r, v in zip(M, b)]
    for i in range(n):
        p = max(range(i, n), key=lambda r: abs(A[r][i]))
        if abs(A[p][i]) < 1e-14:
            return None
        A[i], A[p] = A[p], A[i]
        for r in range(n):
            if r != i:
                k = A[r][i] / A[i][i]
                A[r] = [u - k * w for u, w in zip(A[r], A[i])]
    return [A[i][n] / A[i][i] for i in range(n)]

def exact_points(equations, unknowns, names, seconds=8):
    """Real common solutions as {name: value}, with letters left where whole lines are solutions. None when it failed."""
    try:
        found = limited(seconds, lambda: solve(equations, unknowns, dict=True))
    except Exception:
        return None
    if found is None:
        return None
    out = []
    for s in found:
        point = {n: s.get(n, n) for n in names}
        if any(v.has(I) and abs(im(N(v))) > 1e-12 for v in point.values() if not v.free_symbols):
            continue
        if any(v.free_symbols and v.has(I) for v in point.values()):
            continue
        tidy_ = {}
        for n, v in point.items():
            if not v.free_symbols and v.is_real is not True:
                v = re(v) if v.has(I) else v
            tidy_[n] = neat(v) if size(v) < 200 else v
        if tidy_ not in out:
            out.append(tidy_)
    return out

def recognise(v):
    """An exact value for a decimal one, when a simple one fits to all digits."""
    if abs(v - round(v)) < 1e-9:
        return Integer(round(v))
    for c in (Integer(1), pi, sqrt(2), sqrt(3), E):
        k = v / float(N(c))
        for d in range(1, 13):
            if abs(k * d - round(k * d)) < 1e-9:
                return Rational(round(k * d), d) * c
    return None

def around_point(f, names, at, value, even=False):
    """1 when values around the point are larger, -1 smaller, 0 both, None not clear.
    even: equal values, as along a whole circle of highest points, do not count."""
    g = lambdify(names, f, 'mpmath')
    signs = []
    with mpmath.workdps(60):
        a = [mpmath.mpf(N(v, 60)) for v in at]
        try:
            base = g(*a)
        except Exception:
            return None
        for r in (2, 3, 5, 7):
            seen = set()
            for k in range(240):
                angle = mpmath.mpf(k) * mpmath.pi / 120 + (0 if k % 2 else mpmath.mpf('0.0031'))
                turn = mpmath.mpf((k * 37) % 41 - 20) / 20 * mpmath.pi / 2 if len(a) == 3 else mpmath.mpf(0)
                way = [mpmath.cos(angle) * mpmath.cos(turn), mpmath.sin(angle) * mpmath.cos(turn), mpmath.sin(turn)][:len(a)]
                # Bent paths such as y = 2x² show signs that straight lines miss.
                for bend in (0, 0.5, -0.5, 1, -1, 2, -2) if len(a) == 2 and k % 60 in (1, 0) else (0,):
                    s = mpmath.mpf(10) ** -r
                    if bend:
                        way = [mpmath.mpf(round(float(w))) for w in way]
                    side = [-way[1], way[0]] if bend else way
                    try:
                        v = g(*[p + s * w + bend * s * s * u for p, w, u in zip(a, way, side)]) - base
                        if abs(mpmath.im(v)) > 1e-40:
                            continue
                        v = mpmath.re(v)
                    except Exception:
                        continue
                    seen.add(0 if abs(v) < mpmath.mpf(10) ** -50 else 1 if v > 0 else -1)
            signs.append(seen - {0} if even else seen)
    if all({1, -1} <= s for s in signs):
        return 0
    if all(s == {1} for s in signs):
        return 1
    if all(s == {-1} for s in signs):
        return -1
    return None

KIND_NAMES = {1: r'\min', -1: r'\max', 0: None}
KINDS = {1: 'kindMinimum', -1: 'kindMaximum', 0: 'kindSaddle', None: 'kindUnclear'}

def split_root(w):
    """(a, b, c) when w = a + b√c with one square root, else None."""
    roots = [p for p in w.atoms(Pow) if p.exp == Rational(1, 2) and p.base.free_symbols]
    if len(roots) != 1:
        return None
    r = Dummy('r')
    straight = expand(w.subs(roots[0], r))
    if not straight.is_polynomial(r) or Poly(straight, r).degree() != 1:
        return None
    b, a = Poly(straight, r).all_coeffs()
    return (a, b, roots[0].base) if not a.has(Pow) or a.is_polynomial(*a.free_symbols) else None

def real_part(works):
    """Where works(t) is true, as (from, to) with None for no end. None when it is not one piece."""
    at = sorted({s * 10 ** (k / 12) for k in range(-24, 37) for s in (-1, 1)} | {k / 4 + 0.013 for k in range(-80, 80)})
    good = [works(t) for t in at]
    if not any(good):
        return None
    first, last = good.index(True), len(good) - 1 - good[::-1].index(True)
    if not all(good[first:last + 1]):
        return None
    def edge(inside, outside):
        for _ in range(80):
            middle = (inside + outside) / 2
            if works(middle):
                inside = middle
            else:
                outside = middle
        return inside
    return (None if first == 0 else edge(at[first], at[first - 1]), None if last == len(at) - 1 else edge(at[last], at[last + 1]))

def whole_lines(f, v, whole):
    """What is said about whole lines and curves of critical points: [(tex, value, curve or None, kind)]."""
    out, used, G = [], [], fast(f, v)
    for p in whole:
        if p in used:
            continue
        value, free, moved = simplify(f.subs(p, simultaneous=True)), [n for n in v if p[n] == n], [n for n in v if p[n] != n]
        spots, said, curve = [], None, None
        parts = [fast(p[n], v) for n in v]
        if len(free) == 1:
            k = v.index(free[0])
            def at(t):
                given = [t] * len(v)
                return [h(*given) for h in parts]
            def works(t):
                a = at(t)
                return None not in a and G(*a) is not None
            ends = real_part(works)
            if ends:
                low, high = ends
                a, b = -2.0 if low is None else low, 2.0 if high is None else high
                if a >= b:
                    a, b = (low, low + 4) if low is not None else (high - 4, high)
                spots = [a + (b - a) * s for s in (0.21, 0.47, 0.83)]
            split = split_root(p[moved[0]]) if len(moved) == 1 else None
            other = split and next((o for o in whole if o is not p and [n for n in v if o[n] != n] == moved and simplify(o[moved[0]] - split[0] + split[1] * sqrt(split[2])) == 0), None)
            if split and other and simplify(f.subs(other, simultaneous=True) - value) == 0:
                # x = ±√(16 - y²) is the whole circle x² + y² = 16.
                full = expand((moved[0] - split[0]) ** 2 - split[1] ** 2 * split[2])
                root_only = lambda t: None not in at(t)
                if full.is_polynomial(*v) and real_part(root_only) == ends:
                    used.append(other)
                    number = full.as_coeff_Add()[0]
                    curve = full
                    said = '%s = %s' % (tex(full - number), tex(-number))
            if said is None and ends and ends != (None, None):
                marks = [e if e is None else recognise(e) or recognise_root(e) or Float(e, 6) for e in ends]
                said = tex(free[0])
                if marks[0] is not None and marks[1] is not None:
                    said = r'%s \le %s \le %s' % (tex(marks[0]), said, tex(marks[1]))
                else:
                    said = r'%s \ge %s' % (said, tex(marks[0])) if marks[0] is not None else r'%s \le %s' % (said, tex(marks[1]))
                said = r',\; '.join(['%s = %s' % (tex(n), tex(p[n])) for n in moved] + [said])
        if said is None:
            said = r',\; '.join('%s = %s' % (tex(n), tex(p[n])) if p[n] != n else r'%s \in \mathbb{R}' % tex(n) for n in v)
        if curve is None and len(moved) == 1 and len(v) == 2:
            curve = moved[0] - p[moved[0]]
        kinds = set()
        for t in spots:
            exact = {free[0]: Rational(str(round(t, 6)))}
            kinds.add(around_point(f, v, [p[n].subs(exact) for n in v], f, True))
        out.append((said, value, curve, kinds.pop() if len(kinds) == 1 else None))
    return out

def recognise_root(v):
    """√n or √n/m for a decimal number."""
    for d in range(1, 7):
        n = (v * d) ** 2
        if 0 < round(n) < 10 ** 5 and abs(n - round(n)) < 1e-8 * max(1, n):
            return sqrt(Integer(round(n))) / d * (1 if v > 0 else -1)
    return None

def extrema(q):
    names = names_of(q)
    v = [symbol(n, names) for n in names]
    if len(v) not in (2, 3):
        raise Trouble('threeLetters')
    f = build(q['f'], names)
    if f.free_symbols - set(v):
        raise Trouble('onlyTwo' if len(v) == 2 else 'onlyThree')
    grads = [clean(diff(f, s), v) for s in v]
    if any(d.has(Derivative, Subs) for d in grads):
        raise Trouble('noDerivative')
    waves = any(f.has(k) for k in (sin, cos, tan, cot))
    # Only the tops of fractions have to be zero.
    system_ = [p for p in map(bare, grads) if p != 0]
    steps = [['gradientZero', r'\left\{\begin{array}{l}%s\end{array}\right.' % r' \\ '.join('%s = 0' % tex(d) for d in grads)]]
    notes, whole, points, sharp = [], [], [], []
    exact = exact_points(system_, v, v) if system_ else [dict(zip(v, v))]
    G = fast(f, v)
    inside = lambda p: all(not (d.subs(p, simultaneous=True)).has(nan, zoo, oo) for d in [f] + grads)
    for p in exact or []:
        if any(c.free_symbols for c in p.values()):
            whole.append(p)
            continue
        try:
            at = [float(N(c)) for c in p.values()]
            if G(*at) is None or not inside(p):
                continue
        except Exception:
            continue
        points.append((p, True))
    box = (0.0, 2 * math.pi) if waves else (-12.0, 12.0)
    if waves:
        # Waves repeat, so only one turn is searched.
        points = [(p, e) for p, e in points if all(-1e-9 <= float(N(c)) < 2 * math.pi - 1e-9 for c in p.values())]
    if not whole and (exact is None or waves or not all(p.is_polynomial(*v) for p in system_)):
        close = lambda a, p: max(abs(k - float(N(c))) for k, c in zip(a, p.values())) < 1e-5
        for a in number_points(grads, v, box, 11 if waves else 13):
            if waves and any(k > 2 * math.pi - 1e-7 for k in a) or any(close(a, p) for p, _ in points):
                continue
            guess = [recognise(k) for k in a]
            good = all(g is not None for g in guess) and all(abs(N(d.subs(dict(zip(v, guess)), simultaneous=True))) < 1e-12 for d in grads)
            points.append((dict(zip(v, guess if good else [Float(k, 12) for k in a])), good))
    # Tips and edges, as √(x²+y²) has at zero: there the derivatives do not exist.
    tips = []
    for p in f.atoms(Pow):
        if p.exp.is_Rational and 0 < p.exp < 1 and p.base.free_symbols:
            tips += exact_points([bare(k) for k in [p.base] + [diff(p.base, s) for s in v] if k != 0], v, v, 3) or []
    corners = [k.args[0] for k in f.atoms(Abs)]
    if corners:
        tips += exact_points(corners, v, v, 3) or []
    for p in tips:
        at = [float(N(c)) if not c.free_symbols else None for c in p.values()]
        if None not in at and G(*at) is not None and all(max(abs(a - float(N(c))) for a, c in zip(at, o.values())) > 1e-9 for o, _ in points):
            kind = around_point(f, v, list(p.values()), f.subs(p, simultaneous=True))
            if kind is not None:
                sharp.append((p, kind))
    if exact is None and not points and not whole and not sharp:
        raise Trouble('noExact')
    # A point on a whole line of such points is not named again.
    points = [(p, e) for p, e in points if not any(all(simplify(w[n].subs(p, simultaneous=True) - p[n]) == 0 for n in v) for w in whole)] if whole else points
    H = hessian(f, v).applyfunc(neat) if points else None
    lines, shown = [], []
    points.sort(key=lambda p: [float(N(c)) for c in p[0].values()])
    if len(points) > 16:
        notes.append(['manyPoints', ''])
        points = points[:16]
    if points and len(v) == 2:
        A, B, C = H[0, 0], H[0, 1], H[1, 1]
        D = neat(A * C - B ** 2)
        steps.append(['secondTest', r'D = %s \cdot %s - \left(%s\right)^{2} = %s' % (partial_name(v[0], v[0]), partial_name(v[1], v[1]), partial_name(v[1], v[0]), tex(D))])
    clear = True
    for i, (p, good) in enumerate(points):
        at = list(p.values())
        value = f.subs(p, simultaneous=True)
        value = neat(value) if good else N(value, 12)
        M = H.subs(p, simultaneous=True)
        kind, sure = None, True
        number = [[float(N(c)) for c in M.row(r)] for r in range(M.rows)]
        big = max([abs(c) for r in number for c in r] + [1e-300])
        minors = [Matrix(number)[:k, :k].det() for k in range(1, len(v) + 1)]
        flat = abs(minors[-1]) <= 1e-9 * big ** len(v)
        if not flat:
            kind = 1 if all(m > 0 for m in minors) else -1 if all((m < 0) == (k % 2 == 0) for k, m in enumerate(minors)) else 0
            # Numbers around the point must say the same.
            seen = around_point(f, v, at, value) if good else kind
            if seen is not None and seen != kind:
                raise Trouble('notSure')
        else:
            kind, sure, clear = around_point(f, v, at, value) if good else None, False, False
        write_ = lambda c: tex(c) if good else r'%.6g' % float(c)
        name = 'M_{%d}' % (i + 1) if len(points) > 1 else 'M'
        where = r'%s\left(%s\right)' % (name, r';\; '.join(write_(c) for c in at))
        lines.append({'tex': r'%s,\quad f = %s' % (where, write_(value)), 'about': about(value) if good else None, 'name': KINDS[kind] if sure or kind is None else {1: 'seemsMinimum', -1: 'seemsMaximum', 0: 'kindSaddle'}[kind]})
        shown.append({'at': [float(N(c)) for c in at], 'value': float(N(value)), 'kind': kind})
        if len(v) == 2 and good:
            d = neat(M.det())
            steps.append([KINDS[kind] if sure else 'testSilent', r'%s:\quad D = %s%s' % (name, tex(d), r',\; %s = %s' % (partial_name(v[0], v[0]), tex(neat(M[0, 0]))) if d.is_positive else '')])
        elif good:
            steps.append([KINDS[kind] if sure else 'testSilent', r'%s:\quad \Delta_1 = %s,\; \Delta_2 = %s,\; \Delta_3 = %s' % ((name,) + tuple(tex(neat(M[:k, :k].det())) for k in (1, 2, 3)))])
    for p, kind in sharp:
        value = neat(f.subs(p, simultaneous=True))
        lines.append({'tex': r'\left(%s\right),\quad f = %s' % (r';\; '.join(tex(c) for c in p.values()), tex(value)), 'about': about(value), 'name': {1: 'tipMinimum', -1: 'tipMaximum', 0: 'tipNeither'}[kind]})
        shown.append({'at': [float(N(c)) for c in p.values()], 'value': float(N(value)), 'kind': kind})
    curves = []
    for said, value, curve, kind in whole_lines(f, v, whole):
        lines.append({'tex': r'%s,\quad f = %s' % (said, tex(value)), 'about': None, 'name': {1: 'wholeMinimum', -1: 'wholeMaximum'}.get(kind, 'wholeLine')})
        text = drawn(curve, v) if curve is not None else None
        if text:
            curves.append({'f': text, 'kind': kind})
    if not lines:
        lines = [{'tex': r'\nabla f \neq 0', 'about': None}]
        notes.append(['noCritical', ''])
    if not clear:
        notes.append(['testSilent', ''])
    if waves and points:
        notes.append(['oneTurn', r'0 \le %s < 2\pi' % ',\\, '.join(tex(s) for s in v)])
    if any(not good for _, good in points):
        notes.append(['pointsRounded', ''])
    if exact is None and not waves:
        notes.append(['searchedBox', r'-12 \le %s \le 12' % ',\\, '.join(tex(s) for s in v)])
    if f.has(Abs, sign) or any(p.exp.is_Rational and not p.exp.is_Integer and p.base.free_symbols for p in f.atoms(Pow)):
        notes.append(['sharpPlaces', ''])
    plot = {'f': drawn(f, v), 'names': list(names), 'points': shown, 'curves': curves[:8]} if drawn(f, v) else None
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True if points else None, 'plot': plot}

# ---------- Lagrange multipliers ----------
def lagrange(q):
    names = names_of(q)
    v = [symbol(n, names) for n in names]
    if len(v) not in (2, 3):
        raise Trouble('threeLetters')
    f, g = build(q['f'], names), build(q['g'][0], names) - build(q['g'][1], names)
    if (f.free_symbols | g.free_symbols) - set(v):
        raise Trouble('onlyTwo' if len(v) == 2 else 'onlyThree')
    if not g.free_symbols & set(v):
        raise Trouble('needCondition')
    l = Symbol('λ', real=True)
    df, dg = [diff(f, s) for s in v], [diff(g, s) for s in v]
    F, C = fast(f, v), fast(g, v)
    equations = [a - l * b for a, b in zip(df, dg)] + [g]
    steps = [['lagrangeFunction', r'L = %s - \lambda \left(%s\right)' % (bracket(f), tex(g))],
             ['lagrangeSystem', r'\left\{\begin{array}{l}%s\end{array}\right.' % r' \\ '.join(['%s = %s' % (tex(a), tex(l * b) if b != 0 else '0') for a, b in zip(df, dg)] + ['%s = %s' % (tex(build(q['g'][0], names)), tex(build(q['g'][1], names)))])]]
    # Without λ: both gradients lie on one line. This also finds places where the condition has a corner.
    crosses = [bare(df[i] * dg[j] - df[j] * dg[i]) for i in range(len(v)) for j in range(i)]
    top = bare(g)
    found = exact_points([c for c in map(factor, crosses) if c != 0] + [top], v, v, 8) if any(c != 0 for c in map(expand, crosses)) else []
    same_everywhere = all(simplify(c) == 0 for c in crosses)
    if same_everywhere:
        raise Trouble('constantOn')
    points, whole = [], []
    for p in found or []:
        if any(c.free_symbols for c in p.values()):
            whole.append(p)
            continue
        at = [float(N(c)) for c in p.values()]
        if F(*at) is None or C(*at) is None or abs(C(*at)) > 1e-8:
            continue
        points.append((p, True))
    # The condition is followed with numbers, as the second check.
    walk = condition_points(C, len(v))
    if not walk:
        if found:
            pass
        else:
            raise Trouble('emptyCondition')
    closed = is_closed(C, len(v))
    values = [F(*p) for p in walk]
    values = [w for w in values if w is not None]
    if found is None or not points and not whole:
        # Exact solutions were not found: the best places are improved with numbers.
        for p in number_points([a - l * b for a, b in zip(df, dg)] + [g], v + [l], (-12.0, 12.0), 9) if len(v) == 2 else []:
            guess = [recognise(k) for k in p[:-1]]
            good = all(k is not None for k in guess) and abs(N(g.subs(dict(zip(v, guess)), simultaneous=True))) < 1e-12
            key = dict(zip(v, guess if good else [Float(k, 12) for k in p[:-1]]))
            if all(max(abs(float(N(a)) - float(N(b))) for a, b in zip(key.values(), o.values())) > 1e-6 for o, _ in points):
                points.append((key, good))
        if not points:
            raise Trouble('noExact' if found is None else 'noLagrange')
    lines, notes, shown, numbers = [], [], [], []
    points.sort(key=lambda p: [float(N(c)) for c in p[0].values()])
    for i, (p, good) in enumerate(points[:16]):
        value = f.subs(p, simultaneous=True)
        value = neat(value) if good else N(value, 12)
        numbers.append(float(N(value)))
    if whole:
        for p in whole:
            value = simplify(f.subs(p, simultaneous=True))
            lines.append({'tex': r',\; '.join('%s = %s' % (tex(n), tex(p[n])) for n in v if p[n] != n) + r',\quad f = %s' % tex(value), 'about': None, 'name': 'wholeLine'})
            if not value.free_symbols:
                numbers.append(float(N(value)))
    if closed and values and numbers:
        gap = 1e-3 * max(1, abs(max(values)), abs(min(values)))
        if max(values) > max(numbers) + gap or min(values) < min(numbers) - gap:
            raise Trouble('notSure')
    for i, (p, good) in enumerate(points[:16]):
        at, value = list(p.values()), numbers[i]
        exact = neat(f.subs(p, simultaneous=True)) if good else None
        write_ = lambda c: tex(c) if good else '%.6g' % float(c)
        kind = None
        if closed:
            kind = 'largestOn' if abs(value - max(numbers)) < 1e-9 * max(1, abs(value)) else 'smallestOn' if abs(value - min(numbers)) < 1e-9 * max(1, abs(value)) else None
        if kind is None:
            near = beside(F, C, [float(N(c)) for c in at], dg, v)
            kind = {1: 'conditionMinimum', -1: 'conditionMaximum', 0: 'neitherOn', None: 'kindUnclear'}[near]
        name = 'M_{%d}' % (i + 1) if len(points) > 1 else 'M'
        lines.append({'tex': r'%s\left(%s\right),\quad f = %s' % (name, r';\; '.join(write_(c) for c in at), tex(exact) if good else '%.6g' % value), 'about': about(exact) if good else None, 'name': kind})
        shown.append({'at': [float(N(c)) for c in at], 'value': value, 'kind': {'largestOn': -1, 'conditionMaximum': -1, 'smallestOn': 1, 'conditionMinimum': 1}.get(kind, 0)})
    notes.append(['closedCondition', ''] if closed else ['openCondition', ''])
    if any(not good for _, good in points):
        notes.append(['pointsRounded', ''])
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': bool(values) or None, 'plot': {'f': drawn(f, v), 'g': drawn(g, v), 'names': list(names), 'points': shown} if drawn(f, v) and drawn(g, v) else None}

def between_signs(h, a, b):
    """A place between a and b where h changes its sign."""
    fa = h(a)
    for _ in range(60):
        m = (a + b) / 2
        fm = h(m)
        if fm is None:
            return None
        if (fm > 0) == (fa > 0):
            a, fa = m, fm
        else:
            b = m
    return (a + b) / 2

def condition_points(C, n):
    """Many places where the condition holds."""
    out = []
    for far in (1.6, 6.3, 25.0):
        steps = [far * (2 * (i + 0.31) / 60 - 1) for i in range(61)]
        fixed = steps if n == 2 else [(a, b) for a in steps[::3] for b in steps[::3]]
        for k in fixed:
            for axis in range(n):
                def h(t):
                    p = [k] if n == 2 else list(k)
                    p.insert(axis, t)
                    return C(*p)
                old = None
                for t in steps:
                    now = h(t)
                    if old is not None and now is not None and (now > 0) != (old[1] > 0):
                        r = between_signs(h, old[0], t)
                        if r is not None and abs(h(r) or 0) < 1e-6:
                            p = [k] if n == 2 else list(k)
                            p.insert(axis, r)
                            out.append(p)
                    old = (t, now) if now is not None else None
    return out

def is_closed(C, n):
    """Whether the condition stays in a bounded part: far away its sign never changes."""
    signs = set()
    for r in (40.0, 300.0, 5000.0):
        for k in range(1500):
            if n == 2:
                p = (r * math.cos(k * math.pi / 750 + 0.0007), r * math.sin(k * math.pi / 750 + 0.0007))
                axis = [(r, 0.0), (0.0, r), (-r, 0.0), (0.0, -r)]
            else:
                z = 1 - 2 * (k + 0.5) / 1500
                w = math.sqrt(1 - z * z)
                p = (r * w * math.cos(k * 2.399963), r * w * math.sin(k * 2.399963), r * z)
                axis = [(r, 0.0, 0.0), (0.0, r, 0.0), (0.0, 0.0, r), (-r, 0.0, 0.0), (0.0, -r, 0.0), (0.0, 0.0, -r)]
            for at in [p] + (axis if k < 1 else []):
                c = C(*at)
                if c is None:
                    continue
                signs.add(1 if c > 0 else -1 if c < 0 else 0)
                if len(signs) > 1 or 0 in signs:
                    return False
    return bool(signs)

def beside(F, C, at, dg, v):
    """Compares f with its values beside the point, along the condition: 1 all larger, -1 all smaller."""
    base = F(*at)
    n = len(at)
    grad = [float(N(d.subs(dict(zip(v, at)), simultaneous=True))) for d in dg]
    long = math.sqrt(sum(g * g for g in grad))
    if base is None:
        return None
    if n == 2:
        # Where the condition crosses small circles. This works at its tips and crossings too.
        signs = set()
        for h in (1e-2, 1e-3):
            on = lambda t: C(at[0] + h * math.cos(t), at[1] + h * math.sin(t))
            old = None
            for k in range(361):
                t = k * math.pi / 180 + 0.0007
                now = on(t)
                if old is not None and now is not None and (now > 0) != (old[1] > 0):
                    c = between_signs(on, old[0], t)
                    value = None if c is None else F(at[0] + h * math.cos(c), at[1] + h * math.sin(c))
                    if value is not None and abs(value - base) > 1e-13 * max(1, abs(base)):
                        signs.add(1 if value > base else -1)
                old = (t, now) if now is not None else None
        return signs.pop() if len(signs) == 1 else 0 if signs else None
    if long < 1e-9:
        return None
    unit = [g / long for g in grad]
    other = (1.0, 0.0, 0.0) if abs(unit[0]) < 0.8 else (0.0, 1.0, 0.0)
    a = [unit[1] * other[2] - unit[2] * other[1], unit[2] * other[0] - unit[0] * other[2], unit[0] * other[1] - unit[1] * other[0]]
    la = math.sqrt(sum(k * k for k in a))
    a = [k / la for k in a]
    b = [unit[1] * a[2] - unit[2] * a[1], unit[2] * a[0] - unit[0] * a[2], unit[0] * a[1] - unit[1] * a[0]]
    ways = [[math.cos(t) * p + math.sin(t) * r for p, r in zip(a, b)] for t in [k * math.pi / 12 for k in range(24)]]
    signs = set()
    for h in (1e-2, 1e-3):
        for w in ways:
            start = [p + h * k for p, k in zip(at, w)]
            line_ = lambda t: C(*[p + t * u for p, u in zip(start, unit)])
            lo, hi = line_(-h), line_(h)
            if lo is None or hi is None or (lo > 0) == (hi > 0):
                continue
            t = between_signs(line_, -h, h)
            value = None if t is None else F(*[p + t * u for p, u in zip(start, unit)])
            if value is not None and abs(value - base) > 1e-12 * max(1, abs(base)):
                signs.add(1 if value > base else -1)
    return signs.pop() if len(signs) == 1 else 0 if signs else None

# ---------- double integrals ----------
def inner_integral(f, s, low, high):
    """The inner integral as a formula in the other letter, checked with numbers. Gives (value, antiderivative)."""
    F, rule = find_antiderivative(f, s)
    if F is None or F.has(*[k for k in SPECIAL if k is not None]):
        return None, None
    ends = []
    for end, way in ((high, '-'), (low, '+')):
        v = F.subs(s, end) if end not in (oo, -oo) else nan
        if v.has(nan, zoo, oo, -oo):
            v = limit(F, s, end, way)
        if v.has(nan, zoo, oo, -oo, Limit, AccumulationBounds):
            return None, None
        ends.append(v)
    return neat(ends[0] - ends[1]), F

def check_inner(f, s, low, high, value, o, a, b):
    """Compares the inner integral with numbers at a few places of the outer letter."""
    put = with_numbers(f + low.subs(oo, 0) + high.subs(oo, 0).subs(-oo, 0) + value, o)
    put.pop(s, None)
    seen = 0
    a, b = [N(e.subs(put)) if e not in (oo, -oo) else (Float(-3) if e == -oo else Float(4)) for e in (a, b)]
    for k in (0.23, 0.51, 0.87):
        at = {**put, o: a + (b - a) * k}
        try:
            number, error = number_integral(f.subs(at), s, [low.subs(at), high.subs(at)])
            here = mpmath.mpf(N(value.subs(at), 25))
        except Exception:
            continue
        if abs(number - here) > max(1e-7, 50 * abs(error)) * max(1, abs(here)):
            return False
        seen += 1
    return True if seen else None

def two_parts(f, s, low, high, o, a, b):
    """The whole calculation in one order: (exact, number, inner value, inner antiderivative, outer antiderivative, notes)."""
    inner, F = inner_integral(f, s, low, high)
    if inner is None:
        return None
    ok = check_inner(f, s, low, high, inner, o, a, b)
    if ok is False:
        return None
    v, number, notes, G = definite(inner, o, a, b)
    return v, number, inner, F, G, notes

def turn_region(o, s, a, b, low, high):
    """The same region with the letters the other way round: [(from, to, left, right), …], or None."""
    if any(e.free_symbols - {o} for e in (low, high)) or not all(e.is_finite and not e.free_symbols for e in (a, b)):
        return None
    na, nb = float(N(a)), float(N(b))
    L, H = fast(low, (o,)), fast(high, (o,))
    t = Dummy('t', real=True)
    # Heights at which something changes: the ends, and the turning places of both edges.
    levels = set()
    for e in (low, high):
        levels.update(neat(e.subs(o, c)) for c in (a, b))
        if e.has(o):
            levels.update(neat(e.subs(o, c)) for c in roots_between(diff(e, o), o, a, b))
    try:
        crossings = roots_between(high - low, o, a, b) if high != low else []
        levels.update(neat(low.subs(o, c)) for c in crossings)
        levels = sorted({l for l in levels if l.is_finite and l.is_real}, key=lambda l: float(N(l)))
    except Exception:
        return None
    # The edges, solved for the outer letter.
    sides = [a, b]
    for e in (low, high):
        if e.has(o):
            try:
                roots_ = [p for p in e.atoms(Pow) if p.exp == Rational(1, 2) and p.has(o)]
                k = e.coeff(roots_[0]) if len(roots_) == 1 else 0
                rest = expand(e - k * roots_[0]) if k != 0 else e
                # y = √(1 - x²) is squared first. What does not belong is left out below.
                found = limited(3, lambda: solve((s - rest) ** 2 - k ** 2 * roots_[0].base if k != 0 and not rest.has(o) and not k.has(o) else e - s, o))
            except Exception:
                return None
            if not found:
                return None
            sides.extend(neat(k) for k in found if not k.has(I))
    out = []
    for c, d in zip(levels, levels[1:]):
        nc, nd = float(N(c)), float(N(d))
        if nd - nc < 1e-9:
            continue
        pieces = None
        for part in (0.31, 0.5, 0.77):
            m = nc + (nd - nc) * part
            here = []
            for k, e in enumerate(sides):
                w = fast(e, (s,))(m)
                if w is not None and na - 1e-9 <= w <= nb + 1e-9:
                    here.append((w, k))
            here.sort()
            inside = []
            for (p, i), (r, j) in zip(here, here[1:]):
                if r - p < 1e-9:
                    continue
                u, w = L((p + r) / 2), H((p + r) / 2)
                if u is None or w is None:
                    return None
                if u < m < w:
                    # Neighbouring parts that touch are one.
                    if inside and inside[-1][1] is not None and abs(inside[-1][2] - p) < 1e-9:
                        inside[-1] = (inside[-1][0], j, r)
                    else:
                        inside.append((i, j, r))
            now = [(i, j) for i, j, _ in inside]
            if pieces is None:
                pieces = now
            elif pieces != now:
                # Two edges may name the same line.
                if len(pieces) != len(now) or any(abs((fast(sides[p], (s,))(m) or 0) - (fast(sides[r], (s,))(m) or 0)) > 1e-7 for x_, y_ in zip(pieces, now) for p, r in zip(x_, y_)):
                    return None
        out.extend((c, d, sides[i], sides[j]) for i, j in pieces)
    # Parts that go on with the same edges are put together.
    joined = []
    for part in out:
        if joined and joined[-1][1] == part[0] and joined[-1][2:] == part[2:]:
            joined[-1] = (joined[-1][0], part[1]) + part[2:]
        else:
            joined.append(part)
    return joined if 0 < len(joined) <= 4 else None

def double_name(f, s, low, high, o, a, b, extra=''):
    return r'\int\limits_{%s}^{%s} d%s \int\limits_{%s}^{%s} %s\,d%s' % (tex(a), tex(b), tex(o), tex(low), tex(high), (bracket(f) if f != 1 else '') + extra, tex(s))

def double(q):
    order = q.get('order') or 'x'
    polar = order == 'polar'
    names = names_of(q)
    if len(names) != 2:
        raise Trouble('twoLetters')
    x, y = [symbol(n, names) for n in names]
    f = build(q['f'], names)
    if polar:
        r, phi = Symbol('r', real=True), Symbol('φ', real=True)
        o, s = phi, r
        own = ('φ', 'r')
        F2 = f.subs({x: r * cos(phi), y: r * sin(phi)}, simultaneous=True)
        # The distance is never negative, so √(r²) is r.
        positive = Symbol('r', positive=True)
        F2 = neat(trigsimp(simplify(F2.subs(r, positive)))).subs(positive, r)
        g = neat(expand(F2 * r)) if (F2 * r).is_polynomial(r) and not F2.has(cos, sin) else F2 * r
    else:
        o, s = (x, y) if order == 'x' else (y, x)
        own = tuple(k.name for k in (o, s))
        g = f
    a, b, low, high = [build(q[k], own) if not polar else build(q[k], ('φ', 'r')) for k in ('from', 'to', 'low', 'high')]
    if polar:
        # t may be typed in place of φ.
        a, b, low, high = [e.subs(Symbol('t', positive=True), phi) for e in (a, b, low, high)]
    if a.has(o, s) or b.has(o, s) or low.has(s) or high.has(s):
        raise Trouble('innerEnds')
    plain = not any(e.free_symbols - {o, s} for e in (g, a, b, low, high))
    finite = all(e not in (oo, -oo) for e in (a, b, low, high))
    notes, steps, lines = [], [], []
    if plain and a not in (-oo, oo) and b not in (-oo, oo) and float(N(a)) > float(N(b)):
        raise Trouble('endsOrder')
    if plain and finite:
        na, nb = float(N(a)), float(N(b))
        L, H = fast(low, (o,)), fast(high, (o,))
        gaps = [(L(t), H(t)) for t in [na + (nb - na) * (i + 0.5) / 40 for i in range(40)]]
        if any(u is None or w is None for u, w in gaps):
            raise Trouble('notDefinedInside')
        if any(u > w + 1e-12 for u, w in gaps):
            notes.append(['endsCross', ''])
        if polar and any(u < -1e-12 for u, w in gaps):
            raise Trouble('needPositiveR')
        # f must have values everywhere inside.
        K = fast(g, (o, s))
        lost = sum(K(t, u + (w - u) * (j + 0.4137) / 12) is None for t, (u, w) in zip([na + (nb - na) * (i + 0.5) / 40 for i in range(40)], gaps) for j in range(12))
        if lost > 1:
            raise Trouble('notDefinedInside')
    name = r'\iint\limits_{D} %s\,d%s\,d%s' % (bracket(f) if f != 1 else '', tex(x), tex(y))
    shown = double_name(F2, s, low, high, o, a, b, r' \cdot r') if polar else double_name(g, s, low, high, o, a, b)
    if polar and F2 == 1:
        shown = double_name(r, s, low, high, o, a, b)
    done = two_parts(g, s, low, high, o, a, b)
    turned = None if polar or not plain or any(n[0] == 'endsCross' for n in notes) else turn_region(o, s, a, b, low, high)
    swapped_parts = None
    if turned:
        swapped_parts = r' + '.join(double_name(g, o, l, h, s, c, d) for c, d, l, h in turned)
    value, number, exact_way = None, None, 'own'
    if done:
        value, number, inner, F, G, more = done
        notes.extend(n for n in more if n[0] not in ('lettersPositive',))
        if any(n[0] == 'diverges' for n in more):
            return {'lines': [{'tex': '%s = %s' % (shown, tex(value)) if value is not None else shown, 'about': None}], 'notes': notes, 'steps': [], 'checked': None, 'plot': None}
        steps = double_steps(g, s, low, high, o, a, b, inner, F, G, value)
    if value is None and turned:
        # The other order may be easier, as for e^(y²).
        total, parts, other_steps = Integer(0), [], []
        for c, d, l, h in turned:
            part = two_parts(g, o, l, h, s, c, d)
            if not part or part[0] is None:
                total = None
                break
            total += part[0]
            other_steps += double_steps(g, o, l, h, s, c, d, part[2], part[3], part[4], part[0])
            parts.append(part)
        if total is not None:
            value, exact_way = neat(total), 'turned'
            steps = [['changeOrder', '%s = %s' % (shown, swapped_parts)]] + other_steps
            notes = [n for n in notes if n[0] != 'onlyNumber'] + [['otherOrder', '']]
    # The second check: everything is added up in a different way, straight from the function.
    if plain and finite:
        number = add_up(fast(g, (o, s)), L, H, na, nb)
    if value is None and number is None:
        raise Trouble('noIntegral')
    if value is not None and plain and finite and number is not None and value.is_finite:
        if abs(float(N(value)) - number) > 2e-3 * max(1, abs(number)):
            raise Trouble('notSure')
    if value is not None:
        lines.append(line(shown, value))
    else:
        number = float(number)
        lines.append({'tex': r'%s \approx %s' % (shown, '%.6g' % number), 'about': None})
        notes = [n for n in notes if n[0] != 'onlyNumber'] + [['onlyNumber', '']]
    if polar:
        lines.insert(0, {'tex': '%s = %s' % (name, shown), 'about': None, 'name': 'inPolar'})
        steps.insert(0, ['toPolar', r'%s = r\cos\varphi,\quad %s = r\sin\varphi,\quad d%s\,d%s = r\,dr\,d\varphi' % (tex(x), tex(y), tex(x), tex(y))])
    elif swapped_parts:
        lines.append({'tex': swapped_parts, 'about': None, 'name': 'otherOrderIs'})
    if not plain:
        notes.append(['lettersPositive', ''])
    plot = None
    if plain and finite and drawn(f, (x, y)):
        X = Symbol('x', real=True)
        plot = {'f': drawn(f, (x, y)), 'names': list(names), 'order': order, 'from': na, 'to': nb, 'low': typed(low.subs(o, X)), 'high': typed(high.subs(o, X)), 'value': float(N(value)) if value is not None else number}
        if plot['low'] is None or plot['high'] is None:
            plot = None
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True if number is not None else None, 'plot': plot}

def double_steps(g, s, low, high, o, a, b, inner, F, G, value):
    F = tidy_antiderivative(F, s)
    out = [['innerFirst', r'\int\limits_{%s}^{%s} %s\,d%s = \left. %s \right|_{%s}^{%s} = %s' % (tex(low), tex(high), bracket(g) if g != 1 else '', tex(s), bracket(F), tex(low), tex(high), tex(inner))]]
    whole = r'\int\limits_{%s}^{%s} %s\,d%s' % (tex(a), tex(b), bracket(inner), tex(o))
    if value is not None:
        middle = ''
        if G is not None and not G.has(Piecewise):
            middle = r'\left. %s \right|_{%s}^{%s} = ' % (bracket(tidy_antiderivative(G, o)), tex(a), tex(b))
        out.append(['thenOuter', '%s = %s%s' % (whole, middle, tex(value))])
    return out

# Gauss's places and weights on [-1, 1], for 8 places.
GAUSS = [(-0.9602898564975363, 0.1012285362903763), (-0.7966664774136267, 0.2223810344533745), (-0.5255324099163290, 0.3137066458778873), (-0.1834346424956498, 0.3626837833783620), (0.1834346424956498, 0.3626837833783620), (0.5255324099163290, 0.3137066458778873), (0.7966664774136267, 0.2223810344533745), (0.9602898564975363, 0.1012285362903763)]

def add_up(K, L, H, a, b, parts=12):
    """The double integral added up with numbers. None when the function has no value somewhere."""
    total, step = 0.0, (b - a) / parts
    for i in range(parts):
        middle = a + (i + 0.5) * step
        for p, w in GAUSS:
            t = middle + p * step / 2
            low, high = L(t), H(t)
            if low is None or high is None:
                return None
            h = (high - low) / parts
            for j in range(parts):
                m = low + (j + 0.5) * h
                for r, u in GAUSS:
                    v = K(t, m + r * h / 2)
                    if v is None:
                        return None
                    total += w * u * v * step * h / 4
    return total

TASKS.update({'surface': surface, 'partial': partial, 'limit2': limit_two, 'extrema': extrema, 'lagrange': lagrange, 'double': double})
