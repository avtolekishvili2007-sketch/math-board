# Differential equations: first order by the methods of a textbook, linear ones of any order with
# constant coefficients and Euler's, and systems of two. It is read after several.py. Every solution
# is put back into its equation with plain numbers, and is not shown when it does not fit.
from sympy.integrals.rationaltools import ratint

C, LAM = Symbol('C', real=True), Symbol('lambda')
# Names for the unknown numbers of a trial solution. C and e are taken.
UNKNOWN = 'A B D F G H K L M N P Q R S'.split()

def join_terms(*parts):
    out = ''
    for p in parts:
        if p not in ('', '0'):
            out += p if not out else (' - ' + p[1:].strip() if p.startswith('-') else ' + ' + p)
    return out or '0'

def factor_tex(v):
    return r'\left(%s\right)' % tex(v) if v.is_Add else tex(v)

def answer_tex(v):
    """A solution with C in it. The C stands last, as in a book."""
    if not (v - C).has(C) and v != C:
        return join_terms(tex(v - C), 'C')
    text = tex(v)
    for left, right in ((r'\sqrt{', '}'), (r'\left(', r'\right)')):
        text = patterns.sub(patterns.escape(left) + r'C \+ ((?:(?!\\left|\\right)[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*?) ?' + patterns.escape(right), lambda m: left + m.group(1) + ' + C' + right, text)
    return text

def absorb(v):
    """A number beside C belongs to C."""
    e = expand(v)
    if e.is_polynomial(C) and degree(e, C) == 1:
        a, b = simplify(e.coeff(C, 0)), simplify(diff(v, C))
        k = Mul(*[p for p in Mul.make_args(factor(b)) if not p.free_symbols or all(q.is_positive and len(q.name) == 1 and q.name not in 'xt' for q in p.free_symbols)])
        a = plain_waves(a)
        return min([a, expand(a, log=False)], key=size) + C * simplify(b / k)
    other = neat_solution(v.subs(C, -C))
    return other if weight(other) < weight(v) - 0.01 else v

def plain_waves(v):
    """sin(x + π/4) is written with sin x and cos x."""
    odd_ = [t for t in v.atoms(sin, cos) if t.args[0].is_Add and any(p.is_number and p.has(pi) for p in t.args[0].args)]
    return expand(v.subs({t: expand_trig(t) for t in odd_})) if odd_ else v

def one_log(v):
    """Several logarithms as one, when that is shorter."""
    parts = [[], []]
    for p in Add.make_args(expand(v, log=False)):
        c, l = p.as_coeff_Mul()
        parts[0 if isinstance(l, log) and c.is_Rational else 1].append((c, l))
    if len(parts[0]) < 2:
        return v
    m = ilcm(1, 1, *[c.q for c, _ in parts[0]])
    g = igcd(0, 0, *[int(c * m) for c, _ in parts[0]])
    k = Rational(g, m) * (1 if parts[0][0][0] > 0 else -1)
    inside_ = Integer(1)
    for c, l in parts[0]:
        a, n = l.args[0], c / k
        a = a.args[0] if isinstance(a, Abs) and n % 2 == 0 else a
        inside_ *= a ** n
    inside_ = simplify(inside_)
    if fraction(together(inside_))[0] == 1:
        inside_, k = 1 / inside_, -k
    return k * log(expand(inside_) if inside_.is_polynomial() else inside_) + Add(*[c * l for c, l in parts[1]])

def primes_of(name, k):
    return name + "'" * k if k < 4 else '%s^{(%d)}' % (name, k)

def fits(d, f, x, y, more=()):
    """Whether y'(x) = f(x, y) holds for the formula y, tried with numbers. None when there is nowhere to try."""
    seen = 0
    for c in (Rational(13, 10), Rational(-7, 10), Rational(31, 10)):
        put = {**with_numbers(f, x), C: c}
        put.pop(d, None)
        g = f.subs(d, y)
        put = {**{s: Rational(13 + 4 * i, 10) for i, s in enumerate(sorted((g.free_symbols | y.free_symbols) - {x, C}, key=str))}, C: c}
        a, b = numeric(slope(y, x).subs(put), x), numeric(g.subs(put), x)
        good = bad = 0
        with mpmath.workdps(30):
            for at in more or [0.137, 0.71, 1.43, 2.19, 3.77, -0.23, -0.81, -1.57, -2.61]:
                u, v = a(at), b(at)
                if u is None or v is None:
                    continue
                if abs(u - v) > mpmath.mpf(10) ** -10 * max(1, abs(u)):
                    bad += 1
                else:
                    good += 1
        if bad and bad >= good * 0.25:
            return False
        seen += good
    return True if seen >= 3 else None

def kept(phi, f, x, y, positive=False):
    """Whether phi(x, y) stays the same along the solutions of y' = f."""
    letters = sorted((phi.free_symbols | f.free_symbols) - {x, y}, key=str)
    put = {s: Rational(13 + 4 * i, 10) for i, s in enumerate(letters)}
    phi = phi.subs(put)
    g = lambdify((x, y), [slope(phi, x), slope(phi, y), f.subs(put)], 'mpmath')
    good = 0
    with mpmath.workdps(30):
        for at in [(u, v) for u in ((0.37, 1.43, 2.17, 0.83) if positive else (0.37, 1.43, 2.17, -0.83)) for v in (0.71, 1.21, 2.9, -0.59, -2.03)]:
            try:
                a, b, s = [mpmath.mpmathify(v) for v in g(mpmath.mpf(at[0]), mpmath.mpf(at[1]))]
            except Exception:
                continue
            if any(abs(mpmath.im(v)) > 1e-15 or not mpmath.isfinite(v) for v in (a, b, s)):
                continue
            if abs(a + b * s) > mpmath.mpf(10) ** -10 * max(1, abs(a), abs(b * s)):
                return False
            good += 1
    return True if good >= 3 else None

# ---------- first order ----------
def anti(f, x):
    if f.is_rational_function(x) and not f.is_polynomial(x) and f.free_symbols == {x}:
        # The slow search for steps is not needed here.
        F = ratint(f, x)
    else:
        F, _ = find_antiderivative(f, x)
    if F is None:
        raise Trouble('noIntegral')
    F = plain_waves(tidy_antiderivative(F, x))
    if same_function(f, slope(F, x), x) is False:
        raise Trouble('notSure')
    return F

def logs_of(G):
    """G as a list of (number, what stands in the logarithm), or None when there is anything else in it."""
    out = []
    for part in Add.make_args(expand(G, log=False)):
        c, rest = part.as_independent(*[e for e in part.atoms(log)], as_Add=False) if part.atoms(log) else (part, None)
        if not isinstance(rest, log) or c.free_symbols - {s for s in c.free_symbols if s.is_positive}:
            return None
        a = rest.args[0]
        out.append((c, a.args[0] if isinstance(a, Abs) else a))
    return out

def power_of(H, k=1):
    """e to the power H/k, where a logarithm becomes a power. A sign that changes belongs to C."""
    out, rest = Integer(1), Integer(0)
    for part in Add.make_args(expand(H / k, log=False)):
        found = [e for e in part.atoms(log)]
        c, l = part.as_independent(*found, as_Add=False) if found else (part, None)
        if isinstance(l, log) and not c.atoms(log):
            a = l.args[0]
            a = a.args[0] if isinstance(a, Abs) and c.is_integer else a
            out *= a ** c
        else:
            rest += part
    return out * exp(rest)

def close_sides(G, H, y, x):
    """From G(y) = H(x) + C: (phi that stays the same, text of the answer, formulas for y)."""
    found = logs_of(G)
    if found:
        first = found[0][0]
        ratios = [simplify(c / first) for c, _ in found]
        if all(r.is_Rational for r in ratios):
            many = ilcm(1, 1, *[r.q for r in ratios])
            whole = [r * many for r in ratios]
            g = igcd(0, 0, *[int(v) for v in whole])
            whole, k = [v / g for v in whole], first * g / many
            # y rather than 1/y stands on the left.
            if sum(whole) < 0 or (sum(whole) == 0 and whole[0] < 0):
                whole, k = [-v for v in whole], -k
            left, right = Mul(*[a ** v for (_, a), v in zip(found, whole)]), simplify(power_of(H, k))
            top, under = left.as_numer_denom()
            text = '%s = %s' % (tex(left), tex(C * right))
            e = top - C * right * under
            ways = None
            if degree_of(e, y) in (1, 2) or (size(e) < 14 and left.has(log)):
                try:
                    ways = [w for w in limited(4, lambda: solve(e, y)) or [] if not w.has(I)]
                except Exception:
                    pass
            return left / right, text, [neat_solution(v) for v in ways or []]
    G, H = expand(G, log=False), expand(H, log=False)
    numbers = [part.as_coeff_Mul()[0] for part in Add.make_args(G)]
    m = ilcm(1, 1, *[v.q for v in numbers if v.is_Rational] or [1])
    if all(v.is_Rational and v < 0 for v in numbers):
        m = -m
    G, H = expand(m * G, log=False), expand(m * H, log=False)
    try:
        ways = limited(5, lambda: solve(G - H - C, y)) or []
    except Exception:
        ways = []
    ways = [neat_solution(v) for v in ways if not v.has(I) and size(v) < 60 and not v.has(LambertW)] if len(ways) <= 2 else []
    return G - H, '%s = %s' % (tex(G), join_terms(tex(H) if H != 0 else '', 'C')), ways

def degree_of(v, y):
    try:
        return degree(expand(v), y) if expand(v).is_polynomial(y) else -1
    except Exception:
        return -1

def neat_solution(v):
    tries = [v]
    for make in (simplify, factor, lambda u: expand(u, log=False), cancel):
        try:
            tries.append(make(v))
        except Exception:
            pass
    tries = [plain_waves(t.replace(lambda e: isinstance(e, log) and fraction(e.args[0])[0] == 1, lambda e: -log(1 / e.args[0]))) for t in tries]
    good = [t for t in tries if not t.has(zoo, nan, oo)]
    return min(good or tries, key=weight)

def weight(t):
    minus = 0.5 if t.could_extract_minus_sign() else 0
    under = [fraction(together(k.base))[0] for k in t.atoms(Pow) if k.exp == Rational(1, 2)]
    return size(t) + 3 * len([p for p in t.atoms(Pow) if p.exp.is_negative and p.base.has(Add)]) + minus + sum(3 for u in under if u.could_extract_minus_sign())

def split_two(f, x, y):
    """f = g(x)·h(y), or None."""
    for form in (f, factor(f), expand(f, power_exp=True, mul=False), factor(expand(f, power_exp=True))):
        d = separatevars(form, symbols=(x, y), dict=True)
        if d:
            g, h = d['coeff'] * d[x], d[y]
            # Numbers stand with x, so that the left side stays simple.
            c, h = h.as_coeff_Mul()
            return simplify(g * c), h
    return None

class Way:
    """How a first-order equation was solved."""
    def __init__(self, kind, steps, phi=None, text='', ways=(), others=()):
        self.kind, self.steps, self.phi, self.text, self.ways, self.others = kind, steps, phi, text, list(ways), list(others)

def zeros_of(h, y):
    try:
        found = limited(3, lambda: solve(h, y)) or []
    except Exception:
        found = []
    return [r for r in found if r.is_real is not False and not r.has(I) and size(r) < 20][:6]

def by_parts(f, x, y, name):
    pair = split_two(f, x, y)
    if not pair:
        return None
    g, h = pair
    yt, xt = name, tex(x)
    if not h.has(y):
        H = anti(f, x)
        return Way('odeDirect', [['odeIntegrate', r'%s = \int %s\,d%s = %s' % (yt, bracket(f), xt, join_terms(tex(H), 'C'))]], y - H, '', [H + C])
    left, right = neat(1 / h), g
    steps = [['odeSeparate', r'%s = %s' % (r'\frac{d%s}{%s}' % (yt, tex(h)) if fraction(together(h))[1] == 1 else r'%s\,d%s' % (bracket(left), yt), r'%s\,d%s' % (bracket(right), xt) if right != 1 else 'd' + xt)]]
    G, H = anti(left, y), anti(right, x)
    steps.append(['odeIntegrateBoth', '%s = %s' % (tex(G), join_terms(tex(H), 'C'))])
    phi, text, ways = close_sides(G, H, y, x)
    if text.replace(' ', '') != steps[-1][1].replace(' ', ''):
        steps.append(['odeTidy', text])
    return Way('odeSeparable', steps, phi, text, ways, zeros_of(h, y))

def linear_parts(f, y):
    """f = −P·y + Q as (P, Q), or None."""
    e = expand(f)
    a = diff(e, y)
    a = simplify(a)
    if a.has(y) or a == 0:
        return None
    return neat(-a), neat(simplify(e.subs(y, 0)))

def linear_solution(P, Q, x, name, steps):
    """y' + P·y = Q: (what stands with C, the part without C)."""
    front = join_terms("%s'" % name, tex(P) + ' ' + name if P not in (1, -1) and not P.is_Add else name if P == 1 else '-' + name if P == -1 else r'\left(%s\right) %s' % (tex(P), name))
    steps.append(['odeLinearForm', '%s = %s' % (front, tex(Q))])
    m = simplify(power_of(anti(P, x)))
    steps.append(['odeMu', r'\mu = e^{\int %s\,d%s} = %s' % (bracket(P), tex(x), tex(m))])
    inside_ = neat(simplify(m * Q))
    steps.append(['odeMuTimes', r"\left(%s\right)' = %s" % (factor_tex(m) + r' \cdot ' + name, tex(inside_))])
    J = anti(inside_, x) if inside_ != 0 else Integer(0)
    steps.append(['odeIntegrateBoth', r'%s \cdot %s = %s' % (factor_tex(m), name, join_terms(tex(J) if J != 0 else '', 'C'))])
    rest = plain_waves(simplify(J / m))
    return simplify(1 / m), min([rest, expand(rest, log=False), plain_waves(neat(rest))], key=lambda v: size(v) - (2 if v.is_Add else 0))

def by_linear(f, x, y, name):
    pair = linear_parts(f, y)
    if not pair:
        return None
    steps = []
    a, b = linear_solution(*pair, x, name, steps)
    return Way('odeLinear', steps, (y - b) / a, '', [b + C * a])

def by_ratio(f, x, y, name):
    t, u, X = Symbol('t_0', positive=True), Symbol('u', real=True), Symbol('X_0', positive=True)
    if simplify(f.subs({x: t * X, y: t * y}, simultaneous=True) - f.subs(x, X)) != 0:
        return None
    F = neat(simplify(f.subs({x: X, y: u * X}, simultaneous=True)))
    if F.has(X):
        return None
    h = factor(simplify(F - u))
    xt = tex(x)
    steps = [['odeRatio', r"%s = u %s,\quad %s' = u' %s + u" % (name, xt, name, xt)], ['odeAfter', r"u' %s + u = %s \;\Rightarrow\; u' %s = %s" % (xt, tex(F), xt, tex(h))]]
    if h == 0:
        return Way('odeHomogeneous', steps, y / x, '', [C * x])
    left = neat(1 / h)
    G, H = anti(left, u), log(Abs(x))
    steps += [['odeSeparate', r'%s\,du = \frac{d%s}{%s}' % (bracket(left), xt, xt)], ['odeIntegrateBoth', '%s = %s' % (tex(G), join_terms(tex(H), 'C'))]]
    phi, text, ways = close_sides(G, H, u, x)
    steps += [['odeTidy', text]] if text != steps[-1][1] else []
    back = lambda v: v.subs(u, y / x)
    phi = back(phi)
    if logs_of(phi) is None:
        phi = min([phi, simplify(phi), together(phi), factor(phi), one_log(phi)], key=size)
        if all(p.could_extract_minus_sign() for p in Add.make_args(phi)):
            phi = -phi
    return Way('odeHomogeneous', steps + [['odeBack', r'u = \frac{%s}{%s}' % (name, xt)]], phi, '%s = C' % tex(phi), [neat_solution(x * w) for w in ways], [simplify(r * x) for r in zeros_of(h, u)])

def by_bernoulli(f, x, y, name):
    parts = {}
    for p in Add.make_args(expand(f)):
        c, rest = p.as_independent(y, as_Add=False)
        b, k = rest.as_base_exp() if rest != 1 else (y, Integer(0))
        if b != y or not k.is_Rational:
            return None
        parts[k] = parts.get(k, 0) + c
    others = [k for k in parts if k != 1]
    if len(others) != 1 or others[0] == 0 or 1 not in parts:
        return None
    n, P, Q = others[0], neat(-parts[1]), neat(parts[others[0]])
    z, k, xt = Symbol('z', real=True), 1 - n, tex(x)
    steps = [['odeBernoulli', r"z = %s,\quad z' = %s %s'" % (tex(y ** k), tex(k * y ** (k - 1)), name)]]
    a, b = linear_solution(neat(k * P), neat(k * Q), x, 'z', steps)
    Z = b + C * a
    steps.append(['odeBack', '%s = %s' % (tex(y ** k), tex(Z))])
    m = 1 / k
    Z2 = simplify(together(Z))
    roots_ = [Z2 ** m, -Z2 ** m] if k.is_integer and k % 2 == 0 else [Z2 ** m]
    return Way('odeIsBernoulli', steps, (y ** k - b) / a, '%s = %s' % (tex(y ** k), tex(Z)), [neat_solution(v) if k in (-1, 1) else v for v in roots_], [Integer(0)] if n > 0 else [])

def potential(M, N, x, y):
    F = anti(M, x) if M != 0 else Integer(0)
    rest = simplify(N - slope(F, y))
    if rest.has(x):
        rest = simplify(expand(rest))
        if rest.has(x):
            return None
    return F, rest, (anti(rest, y) if rest != 0 else Integer(0))

def by_exact(M, N, x, y, name, factor_too=True):
    M, N = simplify(M), simplify(N)
    xt, d = tex(x), simplify(diff(M, y) - diff(N, x))
    steps, m = [], None
    form = lambda M, N: join_terms(bracket(M) + r'\,d' + xt, bracket(N) + r'\,d' + name) + ' = 0'
    steps.append(['odeForm', form(M, N)])
    if d != 0:
        if not factor_too:
            return None
        for v, part in ((x, simplify(d / N)), (y, simplify(-d / M) if M != 0 else None)):
            if part is None or part.has(y if v == x else x):
                continue
            m = simplify(power_of(anti(part, v)))
            break
        if m is None:
            return None
        steps.append(['odeFactor', r'\mu = %s' % tex(m)])
        M, N = [min([simplify(m * e), expand(m * e)], key=size) for e in (M, N)]
        steps.append(['odeForm', form(M, N)])
        if simplify(diff(M, y) - diff(N, x)) != 0:
            return None
    steps.append(['odeExactTest', r"\frac{\partial M}{\partial %s} = \frac{\partial N}{\partial %s} = %s" % (name, xt, tex(neat(diff(M, y))))])
    found = potential(M, N, x, y)
    if not found:
        return None
    F, rest, g = found
    steps.append(['odePotential', r'\Phi = \int %s\,d%s = %s' % (bracket(M), xt, join_terms(tex(F) if F != 0 else '', r'g(%s)' % name))])
    steps.append(['odePotentialRest', r"g'(%s) = %s,\quad g(%s) = %s" % (name, tex(rest), name, tex(g))])
    phi = expand(F + g, log=False)
    numbers = [p.as_coeff_Mul()[0] for p in Add.make_args(phi)]
    k = ilcm(1, 1, *[v.q for v in numbers if v.is_Rational] or [1])
    if all(v.is_Rational and v < 0 for v in numbers):
        k = -k
    phi = expand(k * phi, log=False)
    ways = []
    if degree_of(phi, y) in (1, 2) or len([p for p in Add.make_args(phi) if p.has(y)]) == 1:
        try:
            ways = [neat_solution(v) for v in limited(4, lambda: solve(phi - C, y)) or [] if not v.has(I) and size(v) < 50]
        except Exception:
            ways = []
    return Way('odeExact' if m is None else 'odeAlmostExact', steps, phi, '%s = C' % tex(phi), ways if len(ways) <= 2 else [])

def by_line(f, x, y, name):
    """y' = F(ax + by + c)."""
    a, b = simplify(diff(f, x)), simplify(diff(f, y))
    if a == 0 or b == 0:
        return None
    r = simplify(a / b)
    if r.has(x, y):
        return None
    u = Symbol('u', real=True)
    F = simplify(f.subs(y, u - r * x))
    if F.has(x):
        return None
    h = factor(simplify(F + r))
    steps = [['odeLine', r"u = %s,\quad u' = %s" % (tex(r * x + y), join_terms("%s'" % name, tex(r)))], ['odeAfter', "u' = %s" % tex(h)]]
    if h == 0:
        return None
    left = neat(1 / h)
    G = anti(left, u)
    steps += [['odeSeparate', r'%s = d%s' % (r'%s\,du' % bracket(left) if left != 1 else 'du', tex(x))], ['odeIntegrateBoth', '%s = %s' % (tex(G), join_terms(tex(x), 'C'))]]
    phi, text, ways = close_sides(G, x, u, x)
    phi = phi.subs(u, r * x + y)
    return Way('odeOfLine', steps + [['odeBack', 'u = %s' % tex(r * x + y)]], phi, '%s = C' % tex(phi), [neat_solution(w - r * x) for w in ways], [simplify(s - r * x) for s in zeros_of(h, u)])

def by_turning(f, x, y, name):
    """The equation is linear for x as a function of y."""
    pair = linear_parts(simplify(1 / f), x) if f != 0 else None
    if not pair:
        return None
    xt = tex(x)
    steps = [['odeTurn', r"\frac{d%s}{d%s} = %s" % (xt, name, tex(neat(simplify(1 / f))))]]
    a, b = linear_solution(*pair, y, xt, steps)
    return Way('odeTurned', steps, (x - b) / a, '%s = %s' % (xt, tex(b + C * a)), [], zeros_of(f, y) if not f.has(x) else [r for r in zeros_of(f, y) if not r.has(x)])

def find_way(f, x, y, name, form=None):
    """Tries the methods one after another."""
    M, N = form
    tries = [lambda: by_parts(f, x, y, name), lambda: by_linear(f, x, y, name), lambda: by_exact(M, N, x, y, name, False), lambda: by_ratio(f, x, y, name), lambda: by_bernoulli(f, x, y, name), lambda: by_line(f, x, y, name), lambda: by_turning(f, x, y, name), lambda: by_exact(M, N, x, y, name)]
    top, under = fraction(together(f))
    tries.append(lambda: by_exact(-top, under, x, y, name))
    # Something written with dx and dy is first tried as it stands.
    for run in tries:
        try:
            way = limited(9, run)
        except (Trouble, NotImplementedError, ValueError, TypeError, ZeroDivisionError, AttributeError, RecursionError, PolynomialError, KeyError, IndexError):
            continue
        if not way:
            continue
        way.ways = [absorb(w) for w in way.ways if w.has(C)]
        first = [w for w in way.ways if fits(y, f, x, w)]
        way.positive = False
        if way.phi is not None and kept(way.phi, f, x, y) is not True:
            if kept(way.phi, f, x, y, True) is True:
                way.positive = True
            else:
                way.phi = None
        if not first and way.ways:
            first = [w for w in way.ways if fits(y, f, x, w, [0.137, 0.71, 1.43, 2.19, 3.77, 5.3])]
            way.positive = way.positive or bool(first)
        way.ways = first
        if way.ways or way.phi is not None:
            if way.others:
                way.others = [r for r in way.others if fits(y, f, x, r) is True or (not r.has(x) and holds_there(f, x, y, r))]
            return way
    return None

def holds_there(f, x, y, r):
    """Whether the straight line y = r is a solution."""
    try:
        return simplify(f.subs(y, r)) == 0
    except Exception:
        return False

def within(way, x, r):
    """Whether y = r is already one of the solutions, for some C."""
    for w in way.ways:
        try:
            for c in solve(w - r, C):
                if not c.has(x) and c.is_finite:
                    return True
        except Exception:
            pass
        if w.subs(C, 0) == r or simplify(w.subs(C, 0) - r) == 0:
            return True
    return False

def near_start(w, f, x, y, x0, y0):
    """Whether the formula w goes through the point and solves the equation beside it."""
    put = {s: Rational(13 + 4 * i, 10) for i, s in enumerate(sorted((w.free_symbols | f.free_symbols | x0.free_symbols | y0.free_symbols) - {x, y}, key=str))}
    w, f, x0, y0 = [v.subs(put) for v in (w, f, x0, y0)]
    try:
        v = w.subs(x, x0)
        if v.has(zoo, nan) or abs(complex(N(v - y0, 20))) > 1e-9 * max(1, abs(float(N(y0)))):
            v = limit(w, x, x0)
            if abs(complex(N(v - y0, 20))) > 1e-9:
                return False
    except Exception:
        return False
    a, b = numeric(slope(w, x), x), numeric(f.subs(y, w), x)
    with mpmath.workdps(25):
        good = 0
        for h in (0.003, 0.02, 0.07, -0.003, -0.02, -0.07):
            u, v = a(mpmath.mpf(N(x0, 20)) + h), b(mpmath.mpf(N(x0, 20)) + h)
            if u is None or v is None:
                continue
            if abs(u - v) > 1e-9 * max(1, abs(u)):
                return False
            good += 1
    return good >= 2

def start_line(way, f, x, y, name, x0, y0, notes, steps):
    """The solution that goes through a point."""
    left = '%s = ' % name
    here = f.subs({x: x0, y: y0})
    fy = diff(f, y)
    g = fast(fy, (x, y))
    try:
        steep = fy.subs({x: x0, y: y0})
        steep = steep.has(zoo, nan, oo) or any((g(float(N(x0)), float(N(y0)) + e) or 0) > 1e3 for e in (1e-8, -1e-8))
    except Exception:
        steep = False
    flat = [r for r in way.others if near_start(r, f, x, y, x0, y0)]
    if flat:
        if steep:
            notes.append(['odeNotUnique', ''])
        return {'tex': left + tex(flat[0]), 'about': None, 'name': 'odeParticular'}, flat[0]
    for w in way.ways:
        try:
            found = limited(4, lambda: solve(w.subs(x, x0) - y0, C)) or []
        except Exception:
            found = []
        for c in found:
            if not c.is_finite or c.has(I):
                continue
            c = simplify(c)
            u = neat_solution(w.subs(C, c))
            if near_start(u, f, x, y, x0, y0):
                steps.append(['odeFindC', r'%s = %s \;\Rightarrow\; C = %s' % (tex(y0), tex(w.subs(x, x0)) if not w.subs(x, x0).has(zoo, nan) else r'\dots', tex(c))])
                return {'tex': left + tex(u), 'about': None, 'name': 'odeParticular'}, u
    if way.phi is not None:
        c = simplify(way.phi.subs({x: x0, y: y0}))
        if c.is_finite and not c.has(I, zoo, nan) and not here.has(zoo, nan):
            steps.append(['odeFindC', 'C = %s' % tex(c)])
            phi = way.phi
            return {'tex': '%s = %s' % (tex(phi), tex(c)), 'about': None, 'name': 'odeParticular'}, None
    notes.append(['odeStartFails', ''])
    return None, None

def first_order(E_, x, y, p, name, starts):
    e = expand(E_)
    if degree_of(e, p) == 1:
        N_ = simplify(diff(E_, p))
        M = simplify(E_.subs(p, 0))
        branches_ = [(neat(simplify(-M / N_)), (M, N_))]
    else:
        found = limited(5, lambda: solve(E_, p)) or []
        found = [neat(v) for v in found if not v.has(I)]
        if not found or len(found) > 2:
            raise Trouble('odeNoMethod')
        branches_ = [(v, (-v, Integer(1))) for v in found]
    lines, notes, steps, checked = [], [], [], None
    several_ = len(branches_) > 1
    for i, (f, form) in enumerate(branches_):
        if f.has(zoo, nan):
            raise Trouble('notClear')
        solved = "%s' = %s" % (name, tex(f))
        if several_ or form[1] != 1:
            steps.append(['odeSolved', solved])
        way = find_way(f, x, y, name, form)
        if way is None:
            lines.append({'tex': solved, 'about': None})
            notes.append(['odeNoFormula', ''])
            continue
        checked = True
        notes.append([way.kind, ''])
        if way.positive:
            notes.append(['odeXPositive', ''])
        steps += way.steps
        # ± covers two formulas that differ only in their sign.
        ways = way.ways
        if len(ways) == 2 and simplify(ways[0] + ways[1]) == 0:
            plus_ = min(ways, key=lambda w: w.could_extract_minus_sign())
            plus_ = ways[0] if not ways[0].could_extract_minus_sign() else ways[1]
            lines.append({'tex': r'%s = \pm %s' % (name, answer_tex(plus_)), 'about': None, 'name': 'odeGeneral'})
        elif ways:
            for w in ways:
                lines.append({'tex': '%s = %s' % (name, answer_tex(w)), 'about': None, 'name': 'odeGeneral'})
        else:
            lines.append({'tex': way.text or '%s = C' % tex(way.phi), 'about': None, 'name': 'odeGeneral'})
            notes.append(['odeImplicit', ''])
        for r in way.others:
            if not within(way, x, r):
                lines.append({'tex': '%s = %s' % (name, tex(r)), 'about': None, 'name': 'odeAlso'})
        for k, at, value in starts[:1]:
            if k == 0 and not several_:
                l, u = start_line(way, f, x, y, name, at, value, notes, steps)
                if l:
                    lines.append(l)
        if any(w.has(*SPECIAL) for w in ways):
            notes.append(['specialFunction', ', '.join(sorted({tex(s) for w in ways for s in w.atoms(*SPECIAL)}, key=len)[:2])])
    letters = E_.free_symbols - {x, y, p}
    if letters:
        notes.append(['lettersPositive', ''])
    lines, notes = [[v for i, v in enumerate(all_) if v not in all_[:i]] for all_ in (lines, notes)]
    plot = None
    if not letters:
        top, under = fraction(together(branches_[0][0]))
        X, Y = Symbol('x', real=True), Symbol('y', real=True)
        turn = lambda v: typed(v.subs({x: X, y: Y}, simultaneous=True))
        at = [[float(N(a)), float(N(v))] for k, a, v in starts if k == 0 and not a.free_symbols and not v.free_symbols]
        if turn(top) and turn(under):
            plot = {'dx': turn(under), 'dy': turn(top), 'names': [str(x), name], 'starts': at}
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': checked, 'plot': plot}

# ---------- linear equations of higher order ----------
def real_basis(found, x, euler=False):
    """The functions that belong to the roots {root: how many times}. Euler's equation has ln x in place of x."""
    s = log(x) if euler else x
    power = (lambda r: x ** r) if euler else (lambda r: exp(r * x))
    out, done = [], set()
    for r, many in sorted(found.items(), key=lambda t: sort_root(t[0])):
        if r in done:
            continue
        a, b = r.as_real_imag() if r.is_real is False else (r, Integer(0))
        a, b = simplify(a), simplify(b)
        if b != 0:
            other = next((k for k in found if k != r and simplify(k - (a - I * b)) == 0), None)
            if other is None:
                raise Trouble('noExact')
            done.add(other)
            b = -b if b.could_extract_minus_sign() else b
        for j in range(many):
            for t in ([cos(b * s), sin(b * s)] if b != 0 else [Integer(1)]):
                out.append(s ** j * power(a) * t)
    return out

def sort_root(r):
    v = complex(N(r.subs({s: Rational(13 + 4 * i, 10) for i, s in enumerate(sorted(r.free_symbols, key=str))})))
    return (round(v.real, 9), abs(round(v.imag, 9)), v.imag)

def roots_tex(found):
    out, i = [], 1
    for r, many in sorted(found.items(), key=lambda t: sort_root(t[0])):
        names = ','.join(str(i + k) for k in range(many))
        out.append(r'\lambda_{%s} = %s' % (names, tex(r)) if sum(found.values()) > 1 else r'\lambda = %s' % tex(r))
        i += many
    return r',\quad '.join(out)

def quasi(r, x):
    """r as a sum of polynomial · e^(αx) · cos βx or sin βx: {(α, β): [degree, …]}, or None."""
    from sympy.simplify.fu import TR8, TR7
    r = expand(r.rewrite(exp)) if r.has(HyperbolicFunction) else expand(r)
    r = expand(TR8(expand(TR7(r))))
    r = expand(powsimp(r))
    found = {}
    for part in Add.make_args(r):
        c, rest = part.as_independent(x, as_Add=False)
        a, b, deg = Integer(0), Integer(0), 0
        for k in Mul.make_args(rest):
            if k == 1:
                continue
            base, e = k.as_base_exp()
            if k == x or (base == x and e.is_Integer and e > 0):
                deg += int(e)
            elif not base.has(x) and e.has(x) and degree_of(e, x) == 1:
                g = diff(e, x) * log(base)
                a += g
            elif isinstance(k, (sin, cos)) and degree_of(k.args[0], x) == 1 and b == 0:
                b = Abs(diff(k.args[0], x))
            else:
                return None
        key = (simplify(a), simplify(b))
        found[key] = max(found.get(key, 0), deg)
    return found

def try_shape(coefs, r, x, found, name, steps, notes):
    """A particular solution by comparing coefficients. coefs: from y up to the highest derivative."""
    shape = quasi(r, x)
    if shape is None or len(shape) > 4:
        return None
    letters, trial, texts = [], Integer(0), []
    for (a, b), deg in sorted(shape.items(), key=str):
        s = next((many for root, many in found.items() if simplify(root - (a + I * b)) == 0), 0)
        if s:
            notes.append(['odeResonance' if b != 0 and a == 0 and len(coefs) == 3 and coefs[1] == 0 else 'odeRaised', tex(a + I * b) if b != 0 else tex(a)])
        for t in ([cos(b * x), sin(b * x)] if b != 0 else [Integer(1)]):
            own = Integer(0)
            for j in range(deg, -1, -1):
                if len(letters) >= len(UNKNOWN):
                    return None
                l = Symbol(UNKNOWN[len(letters)])
                letters.append(l)
                own += l * x ** j
            trial += x ** s * own * exp(a * x) * t
    left = sum(c * diff(trial, x, k) for k, c in enumerate(coefs)) - expand(r)
    # The numbers are found from enough places, and then the whole is checked.
    from sympy.simplify.fu import TR8, TR7
    left = expand(powsimp(expand(TR8(expand(TR7(expand(expand(left).rewrite(exp) if left.has(HyperbolicFunction) else left)))))))
    table = {}
    for part in Add.make_args(left):
        c, rest = part.as_independent(x, as_Add=False)
        table[rest] = table.get(rest, 0) + c
    solved = solve(list(table.values()), letters, dict=True)
    if not solved:
        return None
    result = trial.subs(solved[0])
    if result.has(*letters):
        return None
    steps.append(['odeTrial', r'%s_p = %s' % (name, tex(trial))])
    steps.append(['odeCompare', r',\quad '.join('%s = %s' % (tex(l), tex(simplify(solved[0][l]))) for l in letters)])
    return Add(*[simplify(p) for p in Add.make_args(expand(result))])

def vary(basis, r, x, name, steps):
    """A particular solution by varying the constants."""
    n = len(basis)
    W = Matrix(n, n, lambda i, j: diff(basis[j], x, i))
    w = simplify(W.det())
    if w == 0:
        raise Trouble('notSure')
    total = Integer(0)
    texts = []
    for j in range(n):
        M = W.copy()
        for i in range(n):
            M[i, j] = r if i == n - 1 else 0
        d = neat(simplify(M.det() / w))
        J = anti(d, x) if d != 0 else Integer(0)
        texts.append(r"C_{%d}' = %s,\quad C_{%d} = %s" % (j + 1, tex(d), j + 1, tex(J)))
        total += J * basis[j]
    steps.append(['odeVary', '%s = %s' % (name, join_terms(*['C_{%d}(%s) %s' % (j + 1, tex(x), tex(b) if b != 1 else '') for j, b in enumerate(basis)]))])
    steps += [['odeVaryPart', s] for s in texts]
    return min([simplify(total), neat(total), expand(total, log=False)], key=size)

def lines_of(coefs, names):
    out = []
    for c, n in reversed(list(zip(coefs, names))):
        if c == 0:
            continue
        out.append(n if c == 1 else '-' + n if c == -1 else (r'\left(%s\right) %s' % (tex(c), n) if c.is_Add else '%s %s' % (tex(c), n)))
    return join_terms(*out)

def slopes(y, x, k):
    for _ in range(k):
        y = slope(y, x)
    return y

def check_linear(coefs, r, x, y):
    """Puts y back into the equation, with numbers."""
    left = sum(c * slopes(y, x, k) for k, c in enumerate(coefs)) - r
    put = {s: Rational(13 + 4 * i, 10) for i, s in enumerate(sorted(set().union(y.free_symbols, r.free_symbols, *[c.free_symbols for c in coefs]) - {x}, key=str))}
    g = numeric(left.subs(put), x)
    big = numeric(sum(Abs(c * slopes(y, x, k)) for k, c in enumerate(coefs)).subs(put), x)
    good = 0
    with mpmath.workdps(40):
        for at in (0.137, 0.71, 1.43, 2.19, 3.77, -0.23, -0.81, -1.57):
            v, m = g(at), big(at)
            if v is None or m is None:
                continue
            if abs(v) > mpmath.mpf(10) ** -15 * max(1, m):
                raise Trouble('notSure')
            good += 1
    return True if good >= 3 else None

def use_conditions(general_, consts, x, starts, name, lines, notes, steps):
    """Finds the constants from conditions such as y(0) = 1 and y'(0) = 0."""
    rows = [simplify(slopes(general_, x, k).subs(x, at) - value) for k, at, value in starts]
    if any(r.has(zoo, nan, oo) for r in rows):
        notes.append(['odeStartFails', ''])
        return None
    steps.append(['odeUseStart', r'\begin{cases} %s \end{cases}' % r' \\ '.join('%s = %s' % (tex(simplify(slopes(general_, x, k).subs(x, at))), tex(value)) for k, at, value in starts)])
    found = solve(rows, consts, dict=True)
    if not found:
        notes.append(['odeNoneFits', ''])
        return None
    values = {c: simplify(found[0].get(c, c)) for c in consts}
    y = general_.subs(values, simultaneous=True)
    steps.append(['odeConstants', r',\quad '.join('%s = %s' % (tex(c), tex(v)) for c, v in values.items() if v != c) or '0 = 0'])
    if any(v.has(*consts) for v in values.values()):
        notes.append(['odeManyFit', ''])
    y = min([expand(y, log=False), simplify(y)], key=size)
    lines.append({'tex': '%s = %s' % (name, tex(y)), 'about': None, 'name': 'odeParticular'})
    return values if not any(v.free_symbols for v in values.values()) else None

def higher_order(E_, x, y, ps, n, name, starts):
    unknown = [y] + ps[:n]
    names = [name] + [primes_of(name, k) for k in range(1, n + 1)]
    coefs = [simplify(diff(E_, u)) for u in unknown]
    linear_ = not any(c.has(*unknown) for c in coefs)
    lines, notes, steps = [], [], []
    letters = E_.free_symbols - {x} - set(unknown)
    if not linear_:
        return bent_order(E_, x, y, ps, n, name, starts, letters)
    r = simplify(-E_.subs({u: 0 for u in unknown}))
    lead = coefs[-1]
    even = [simplify(c / lead) for c in coefs]
    free = neat(simplify(r / lead))
    consts = list(symbols('C_1:%d' % (n + 1), real=True))
    euler = False
    if any(c.has(x) for c in even):
        scaled = [simplify(c * x ** (n - k)) for k, c in enumerate(even)]
        if not any(c.has(x) for c in scaled):
            euler = True
        elif even[0] == 0 and n == 2:
            return lower_order(E_, x, y, ps, name, starts, consts, even, free, letters)
        else:
            raise Trouble('odeNoMethod')
    if euler:
        l = LAM
        steps.append(['odeEuler', r'%s = %s^{\lambda}' % (name, tex(x))])
        poly = expand(sum(c * Mul(*[l - i for i in range(k)]) for k, c in enumerate(scaled)))
        notes += [['odeIsEuler', ''], ['odeRightSide', '']]
    else:
        whole = [c for c in even]
        poly = sum(c * LAM ** k for k, c in enumerate(whole))
        notes.append(['odeConstant', ''] if n > 2 or r != 0 else ['odeConstantFree', ''])
    d = ilcm(1, 1, *[c.q for c in Poly(poly, LAM).all_coeffs() if c.is_Rational])
    steps.append(['odeCharacteristic', '%s = 0' % tex(expand(d * poly))])
    found = roots(Poly(poly, LAM))
    if sum(found.values()) != n or any(size(k) > 16 for k in found):
        raise Trouble('odeRoots')
    if any(k.is_real is None for k in found):
        found = {k: v for k, v in found.items()}
        notes.append(['odeRootsDiffer', ''])
        s = log(x) if euler else x
        basis = [x ** k if euler else exp(k * x) for k in found]
        if any(v > 1 for v in found.values()):
            raise Trouble('odeRoots')
    else:
        found = {simplify(k): v for k, v in found.items()}
        basis = real_basis(found, x, euler)
    steps.append(['odeRootsAre', roots_tex(found)])
    home = Add(*[c * b for c, b in zip(consts, basis)], evaluate=True)
    steps.append(['odeHomogeneousPart', r'%s_h = %s' % (name, tex(home)) if free != 0 else '%s = %s' % (name, tex(home))])
    part = Integer(0)
    if free != 0:
        part = None
        if not euler:
            try:
                part = limited(8, lambda: try_shape(even, free, x, found, name, steps, notes))
            except (NotImplementedError, ValueError, TypeError, AttributeError):
                part = None
        if part is None:
            part = vary(basis, free, x, name, steps)
            # What only repeats the first part is left out.
            part = Add(*[p for p in Add.make_args(expand(part, log=False)) if not any(not simplify(p / b).has(x) for b in basis)])
        steps.append(['odePartIs', r'%s_p = %s' % (name, tex(part))])
    whole_ = home + part
    checked = check_linear(even, free, x, whole_)
    if checked is None:
        raise Trouble('notSure')
    lines.append({'tex': '%s = %s' % (name, tex(home) if part == 0 else join_terms(tex(home), tex(part))), 'about': None, 'name': 'odeGeneral'})
    values = use_conditions(whole_, consts, x, starts, name, lines, notes, steps) if starts else None
    # Swinging: y″ + 2δy′ + ω²y.
    if n == 2 and not euler and even[1].is_nonnegative and even[0].is_positive and not letters:
        gap = simplify(even[1] ** 2 - 4 * even[0])
        notes.append(['swingFree' if even[1] == 0 else 'swingUnder' if gap < 0 else 'swingCritical' if gap == 0 else 'swingOver', ''])
    if part.has(*SPECIAL):
        notes.append(['specialFunction', ', '.join(sorted({tex(s) for s in part.atoms(*SPECIAL)}, key=len)[:2])])
    if letters:
        notes.append(['lettersPositive', ''])
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': checked, 'plot': curves_plot(basis, part, values, consts, x, name, starts, letters)}

def curves_plot(basis, part, values, consts, x, name, starts, letters):
    if letters or not 1 <= len(basis) <= 4:
        return None
    X = Symbol('x', real=True)
    texts = [typed(b.subs(x, X)) for b in basis]
    p = typed(part.subs(x, X))
    if None in texts or p is None:
        return None
    return {'basis': texts, 'part': p, 'names': [str(x), name], 'values': [float(N(values[c])) for c in consts] if values else None, 'marks': [[float(N(a)), float(N(v))] for k, a, v in starts if k == 0 and not a.free_symbols and not v.free_symbols]}

def lower_order(E_, x, y, ps, name, starts, consts, even, free, letters):
    """y″ + P(x)·y′ = Q(x): first p = y′."""
    steps, notes, lines = [['odeLower', r"p = %s',\quad p' = %s''" % (name, name)]], [['odeNoY', '']], []
    if even[1] == 0:
        a, b = Integer(1), anti(free, x)
    else:
        a, b = linear_solution(neat(even[1]), free, x, 'p', steps)
    c1, c2 = consts
    steps.append(['odeBack', "%s' = %s" % (name, tex(b + c1 * a))])
    A_, B_ = anti(a, x), anti(b, x) if b != 0 else Integer(0)
    # A number in front belongs to the constant.
    k, A_ = A_.as_coeff_Mul()
    whole_ = c1 * A_ + c2 + B_
    steps.append(['odeIntegrateBoth', '%s = %s' % (name, tex(whole_))])
    checked = check_linear(even, free, x, whole_)
    lines.append({'tex': '%s = %s' % (name, tex(whole_)), 'about': None, 'name': 'odeGeneral'})
    values = use_conditions(whole_, consts, x, starts, name, lines, notes, steps) if starts else None
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': checked, 'plot': curves_plot([A_, Integer(1)], B_, values, consts, x, name, starts, letters)}

def bent_order(E_, x, y, ps, n, name, starts, letters):
    """An equation of second order that is not linear."""
    if n != 2:
        raise Trouble('odeNoMethod')
    found = solve(E_, ps[1])
    if len(found) != 1:
        raise Trouble('odeNoMethod')
    g, p = neat(found[0]), ps[0]
    steps = [['odeSolved', "%s'' = %s" % (name, tex(g).replace("y_{1}", "y'"))]]
    if not g.has(y):
        q = Symbol('p', real=True)
        f = g.subs(p, q)
        way = find_way(f, x, q, 'p', (-f, Integer(1)))
        if way and way.ways:
            w = way.ways[0]
            try:
                F = anti(w, x)
            except Trouble:
                F = None
            if F is not None:
                c1, c2 = symbols('C_1 C_2', real=True)
                whole_ = F.subs(C, c1) + c2
                gone = lambda u: slope(slope(u, x), x) - g.subs(p, slope(u, x))
                left = gone(whole_).subs({c1: Rational(13, 10), **{s: Rational(17, 10) for s in letters}})
                t = numeric(left, x)
                values = [t(v) for v in (0.137, 0.71, 1.43, 2.19, -0.23, -0.81)]
                values = [v for v in values if v is not None]
                if len(values) >= 2 and all(abs(v) < 1e-8 for v in values):
                    steps = [['odeLower', r"p = %s',\quad p' = %s''" % (name, name)]] + way.steps + [['odeBack', "%s' = %s" % (name, tex(w.subs(C, c1)))], ['odeIntegrateBoth', '%s = %s' % (name, tex(whole_))]]
                    lines = [{'tex': '%s = %s' % (name, tex(whole_)), 'about': None, 'name': 'odeGeneral'}]
                    for r in way.others:
                        if not within(way, x, r):
                            lines.append({'tex': '%s = %s' % (name, tex(join_c(anti(r, x) if r != 0 else Integer(0)))), 'about': None, 'name': 'odeAlso'})
                    return {'lines': lines, 'notes': [['odeNoY', '']], 'steps': steps, 'checked': True, 'plot': None}
    if g.has(x):
        raise Trouble('odeNoMethod')
    done = limited(12, lambda: by_height(g, x, y, p, name, letters))
    if done:
        return done
    # Without x it becomes a system for y and v = y′, and that can be drawn.
    v = Symbol('v', real=True)
    out = flow_answer(v, g.subs(p, v), y, v, str(x), [name, 'v'], [])
    out['notes'] = [['odeAsSystem', "v = %s'" % name], ['odeNoFormula', '']] + out['notes']
    at = {k: value for k, a, value in starts}
    if 0 in at and 1 in at and out['plot'] and not (at[0].free_symbols | at[1].free_symbols):
        out['plot']['starts'] = [[float(N(at[0])), float(N(at[1]))]]
    return out

def join_c(v):
    return v + C

def by_height(g, x, y, p, name, letters):
    """y″ = g(y, y′): p = y′ is taken as a function of y, so that y″ = p·p′."""
    q = Symbol('p', real=True)
    f = neat(simplify(g.subs(p, q) / q))
    way = find_way(f, y, q, 'p', (-f, Integer(1)))
    if not way or len(way.ways) != 1:
        return None
    c1, c2 = symbols('C_1 C_2', real=True)
    w = way.ways[0].subs(C, c1)
    try:
        last = by_parts(w, x, y, name)
    except Trouble:
        return None
    if not last or not last.ways or len(last.ways) > 1:
        return None
    whole_ = last.ways[0].subs(C, c2)
    left = slopes(whole_, x, 2) - g.subs({y: whole_, p: slope(whole_, x)}, simultaneous=True)
    t = numeric(left.subs({c1: Rational(13, 10), c2: Rational(7, 10), **{s: Rational(17, 10) for s in letters}}), x)
    values = [v for v in [t(k) for k in (0.137, 0.71, 1.43, 2.19, -0.23, -0.81)] if v is not None]
    if len(values) < 2 or any(abs(v) > 1e-8 for v in values):
        return None
    fix = lambda text: text.replace('C', 'C_{2}').replace('C_{2}_{1}', 'C_{1}')
    steps = [['odeHeight', r"p(%s) = %s',\quad %s'' = p \cdot p'" % (name, name, name)], ['odeAfter', "p' = %s" % tex(f)]] + way.steps
    steps += [['odeBack', "%s' = %s" % (name, tex(w))]] + [[k, fix(v)] for k, v in last.steps]
    lines = [{'tex': '%s = %s' % (name, tex(whole_)), 'about': None, 'name': 'odeGeneral'}]
    if simplify(g.subs(p, 0)) == 0:
        lines.append({'tex': '%s = C' % name, 'about': None, 'name': 'odeAlso'})
    return {'lines': lines, 'notes': [['odeNoX', '']] + ([['lettersPositive', '']] if letters else []), 'steps': steps, 'checked': True, 'plot': None}

def equation(q):
    name, var = q['fn'], q['x']
    main = tuple([var, name] + ['%s_%d' % (name, k) for k in range(1, 5)])
    x, y, *ps = [symbol(n, main) for n in main]
    left, right = [build(t, main) for t in q['eq']]
    E_ = left - right
    n = max([k + 1 for k, p in enumerate(ps) if E_.has(p)] or [0])
    if n == 0:
        raise Trouble('odeNoPrime')
    starts = [(int(c['k']), build(c['at'], main), build(c['value'], main)) for c in q.get('starts', [])]
    if any(a.has(x, y) or v.has(x, y) for _, a, v in starts):
        raise Trouble('odeStartNumbers')
    if any(k >= n for k, _, _ in starts):
        raise Trouble('odeStartOrder')
    if n == 1:
        return first_order(E_, x, y, ps[0], name, starts)
    return higher_order(E_, x, y, ps, n, name, starts)

# ---------- systems of two ----------
def kind_of(t, d, same=False):
    """What a point of rest looks like, from the trace and the determinant, in plain numbers."""
    e = 1e-10 * max(1, abs(t), abs(d))
    if abs(d) <= e:
        return 'restLine'
    if d < 0:
        return 'restSaddle'
    gap = t * t - 4 * d
    if abs(t) <= e:
        return 'restCentre'
    way = 'Stable' if t < 0 else 'Unstable'
    if gap < -e:
        return 'restSpiral' + way
    if abs(gap) <= e:
        return ('restStar' if same else 'restBent') + way
    return 'restNode' + way

def matrix_solution(A, t, steps):
    """The two columns that make up every solution of X' = A·X."""
    s = Symbol('lambda')
    p = expand(A.charpoly(s).as_expr())
    steps.append(['odeCharacteristic', r'\det\left(A - \lambda E\right) = %s = 0' % tex(p)])
    found = roots(Poly(p, s))
    found = {simplify(k): v for k, v in found.items()}
    if any(k.is_real is None for k in found) or sum(found.values()) != 2:
        raise Trouble('odeRoots')
    steps.append(['odeRootsAre', roots_tex(found)])
    values = sorted(found, key=sort_root)
    turn = lambda k: (A - k * eye(2)).applyfunc(simplify).nullspace(simplify=True)
    if values[0].is_real is False:
        r = next(k for k in values if im(k).is_positive)
        w = turn(r)[0]
        w = w.applyfunc(lambda v: simplify(v * fraction(together(w[0] if w[1] == 1 else w[1]))[1]))
        a, b = simplify(re(r)), simplify(im(r))
        steps.append(['odeVectors', r'\lambda = %s:\quad v = %s' % (tex(r), grid(w))])
        u, v = w.applyfunc(lambda k: simplify(re(k))), w.applyfunc(lambda k: simplify(im(k)))
        return found, [exp(a * t) * (u * cos(b * t) - v * sin(b * t)), exp(a * t) * (u * sin(b * t) + v * cos(b * t))], []
    if len(values) == 2:
        w = [clear(turn(k)[0]) for k in values]
        steps.append(['odeVectors', r',\quad '.join(r'\lambda = %s:\; v = %s' % (tex(k), grid(v)) for k, v in zip(values, w))])
        return found, [exp(k * t) * v for k, v in zip(values, w)], w
    k, own = values[0], turn(values[0])
    if len(own) == 2:
        return found, [exp(k * t) * Matrix([1, 0]), exp(k * t) * Matrix([0, 1])], []
    v = clear(own[0])
    a, b = symbols('a_0 b_0')
    B = A - k * eye(2)
    s_ = solve(list(B * Matrix([a, b]) - v), [a, b], dict=True)[0]
    u = Matrix([a, b]).subs(s_).subs({a: 0, b: 0})
    steps.append(['odeVectors', r'\lambda = %s:\; v = %s,\quad \left(A - \lambda E\right)u = v:\; u = %s' % (tex(k), grid(v), grid(u))])
    return found, [exp(k * t) * v, exp(k * t) * (t * v + u)], [v]

def flow_answer(f, g, x, y, time_, names, starts, texts=None):
    """x' = f(x, y), y' = g(x, y)."""
    steps, notes, lines = [], [], []
    letters = (f.free_symbols | g.free_symbols) - {x, y}
    J = Matrix([[diff(f, x), diff(f, y)], [diff(g, x), diff(g, y)]]).applyfunc(simplify)
    X, Y = Symbol('x', real=True), Symbol('y', real=True)
    turn = lambda v: typed(v.subs({x: X, y: Y}, simultaneous=True))
    plot = {'dx': turn(f), 'dy': turn(g), 'names': names, 'flow': True, 'points': [], 'starts': [[float(N(a)), float(N(b))] for a, b in starts if not (a.free_symbols | b.free_symbols)]} if not letters else None
    if plot and not (plot['dx'] and plot['dy']):
        plot = None
    checked, t = None, Symbol(time_, real=True)
    fixed = not J.has(x, y)
    if fixed and not letters.intersection({t}):
        A, b = J, Matrix([f, g]).subs({x: 0, y: 0})
        put = {s: Rational(13 + 4 * i, 10) for i, s in enumerate(sorted(letters, key=str))}
        T, D = [float(N(v.subs(put))) for v in (A.trace(), A.det())]
        rest = Matrix([0, 0])
        lines_of_rest = True
        steps.append(['odeMatrix', 'A = %s' % grid(A)])
        if b != zeros(2, 1):
            if A.det() == 0:
                raise Trouble('odeNoMethod')
            rest = (-A.inv() * b).applyfunc(simplify)
            steps.append(['odeRest', r'%s = %s,\quad %s = %s' % (names[0], tex(rest[0]), names[1], tex(rest[1]))])
        found, columns_, own = matrix_solution(A, t, steps)
        c1, c2 = symbols('C_1 C_2', real=True)
        parts = [expand(c1 * columns_[0][i] + c2 * columns_[1][i]) for i in range(2)]
        parts = [Add(*[factor_terms(w) for w in by_constant(p, (c1, c2))]) for p in parts]
        whole_ = Matrix(parts) + rest
        left = (whole_.diff(t) - A * whole_ - b).applyfunc(lambda v: simplify(expand(v)))
        if left != zeros(2, 1):
            raise Trouble('notSure')
        checked = True
        for i in range(2):
            lines.append({'tex': '%s = %s' % (names[i], join_terms(tex(parts[i]), tex(rest[i]))), 'about': None, 'name': 'odeGeneral' if i == 0 else None})
        if texts:
            rows = [simplify(whole_[i].subs(t, at) - v) for i, at, v in texts]
            found_ = solve(rows, [c1, c2], dict=True)
            if found_ and len(texts) == 2:
                values = {c: simplify(found_[0].get(c, c)) for c in (c1, c2)}
                steps.append(['odeConstants', r',\quad '.join('%s = %s' % (tex(c), tex(v)) for c, v in values.items())])
                for i in range(2):
                    v = expand(whole_[i].subs(values))
                    lines.append({'tex': '%s = %s' % (names[i], tex(min([v, simplify(v)], key=size))), 'about': None, 'name': 'odeParticular' if i == 0 else None})
            elif not found_:
                notes.append(['odeNoneFits', ''])
        for l in lines:
            if l.get('name') is None:
                l.pop('name', None)
        if not letters:
            kind = kind_of(T, D, A == A[0, 0] * eye(2))
            notes.append([kind, r'\left(%s;\; %s\right)' % (tex(rest[0]), tex(rest[1])) if kind != 'restLine' else ''])
            if plot:
                plot['points'] = [{'at': [float(N(v)) for v in rest], 'kind': kind}] if kind != 'restLine' else []
                # The straight ways in and out.
                plot['lines'] = [[float(N(w[0])), float(N(w[1]))] for w in own] if kind != 'restLine' else []
                plot['linear'] = True
        else:
            notes.append(['lettersPositive', ''])
        return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': checked, 'plot': plot}
    if letters:
        raise Trouble('odeLetters')
    # Not linear: the points of rest, and what the flow looks like beside each.
    steps.append(['odeRestWhere', r'\begin{cases} %s = 0 \\ %s = 0 \end{cases}' % (tex(f), tex(g))])
    points = exact_points([f, g], [x, y], (x, y))
    if points is None:
        points = []
        notes.append(['odeRestUnknown', ''])
    for p in points:
        if any(v.free_symbols for v in p.values()):
            free_ = [k for k in (x, y) if p[k] == k]
            lines.append({'tex': r',\; '.join('%s = %s' % (n, tex(p[k])) if p[k] != k else r'%s \in \mathbb{R}' % n for k, n in zip((x, y), names)), 'about': None, 'name': 'restLine'})
    points = [p for p in points if not any(v.free_symbols for v in p.values())]
    if f.has(sin, cos, tan) or g.has(sin, cos, tan):
        notes.append(['odeWaves', ''])
        # One period to each side is enough for a picture.
        more = []
        for p in points:
            for k in (-2, 0, 2):
                m = {x: p[x] + k * pi, y: p[y]}
                if all(simplify(e.subs(m)) == 0 for e in (f, g)) and m not in more and abs(float(N(m[x]))) < 7:
                    more.append(m)
        points = more
    points = sorted(points, key=lambda p: (float(N(p[x])), float(N(p[y]))))[:12]
    steps.append(['odeJacobian', 'J = %s' % grid(J)])
    f_, g_ = numeric2(f, (x, y)), numeric2(g, (x, y))
    for i, p in enumerate(points):
        at = [float(N(p[x])), float(N(p[y]))]
        if any(v is None or abs(v) > 1e-7 for v in (f_(*at), g_(*at))):
            raise Trouble('notSure')
        A = J.subs(p).applyfunc(simplify)
        if A.has(zoo, nan, oo):
            continue
        T, D = float(N(A.trace())), float(N(A.det()))
        kind = kind_of(T, D, A == A[0, 0] * eye(2))
        # A straightened system cannot tell a centre from a slow spiral.
        kind = {'restCentre': 'restCentreMaybe', 'restLine': 'restUnclear'}.get(kind, kind)
        label = 'M_{%d}' % (i + 1) if len(points) > 1 else 'M'
        lines.append({'tex': r'%s\left(%s;\; %s\right)' % (label, tex(p[x]), tex(p[y])), 'about': None, 'name': kind})
        steps.append(['odeBeside', r'%s:\quad %s,\quad %s' % (label, 'J = %s' % grid(A), eigen_tex(A))])
        if plot:
            plot['points'].append({'at': at, 'kind': kind})
    if not lines:
        lines.append({'tex': r'\begin{cases} %s = 0 \\ %s = 0 \end{cases}\;\Rightarrow\; \varnothing' % (tex(f), tex(g)) if not notes else r"%s' = %s,\quad %s' = %s" % (names[0], tex(f), names[1], tex(g)), 'about': None})
        if not notes:
            notes.append(['odeNoRest', ''])
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True if points else None, 'plot': plot}

def numeric2(f, names):
    return fast(f, names)

def eigen_tex(A):
    s = Symbol('lambda')
    found = roots(Poly(A.charpoly(s).as_expr(), s))
    if sum(found.values()) == 2 and all(size(k) < 14 for k in found):
        return roots_tex({simplify(k): v for k, v in found.items()})
    T, D = complex(N(A.trace())), complex(N(A.det()))
    w = (T * T - 4 * D) ** 0.5
    say = lambda v: '%.4g' % v.real if abs(v.imag) < 1e-12 else '%.4g %s %.4g i' % (v.real, '+' if v.imag > 0 else '-', abs(v.imag))
    return r'\lambda_{1} \approx %s,\quad \lambda_{2} \approx %s' % (say((T - w) / 2), say((T + w) / 2))

def by_constant(p, consts):
    """The terms that belong to each constant, together."""
    return [w for w in [Add(*[k for k in Add.make_args(p) if k.has(c)]) for c in consts] if w != 0]

def two_equations(q):
    names, time_ = q['names'], q['x']
    main = tuple(names + [time_])
    x, y, t = [symbol(n, main) for n in main]
    f, g = [build(s, main) for s in q['sides']]
    f, g = simplify(f), simplify(g)
    if f.has(t) or g.has(t):
        raise Trouble('odeTime')
    texts = [(int(c['k']), build(c['at'], main), build(c['value'], main)) for c in q.get('starts', [])]
    if any(a.has(x, y, t) or v.has(x, y, t) for _, a, v in texts):
        raise Trouble('odeStartNumbers')
    both = {k: v for k, _, v in texts}
    starts = [(both[0], both[1])] if 0 in both and 1 in both and texts[0][1] == texts[-1][1] else []
    return flow_answer(f, g, x, y, time_, names, starts, texts)

TASKS.update({'ode': equation, 'odesystem': two_equations})
