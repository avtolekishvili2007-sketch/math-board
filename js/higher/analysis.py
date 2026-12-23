# Sequences, series, power series and the full study of a function. It is read after calculus.py and
# uses its tools. Every claim is also tried with plain numbers, and is not shown when they disagree.
from sympy.functions.combinatorial.factorials import factorial, binomial, factorial2
from sympy.simplify.combsimp import combsimp
from sympy.calculus.util import periodicity

OSCILLATING = (sin, cos, tan, cot, sec, csc)
POSITIVE = Symbol('X', positive=True)

def index_of(q):
    """The letter that counts, as a whole number."""
    name = q.get('n') or q['x']
    LETTERS[name] = Symbol(name, integer=True, positive=True)
    return LETTERS[name]

# ---------- parts that repeat, such as (−1)ⁿ ----------
def repeating(f, n):
    """The parts of f that take the same values again and again, and after how many steps."""
    found, steps = [], 1
    for p in f.atoms(Pow):
        if p.base.is_number and p.base.is_negative and p.exp.has(n) and p.exp.is_polynomial(n):
            found.append(p)
            steps = ilcm(steps, 2 * ilcm(1, *[c.q for c in Poly(p.exp, n).all_coeffs() if c.is_Rational]))
    for t in f.atoms(*OSCILLATING):
        a = expand(t.args[0] / pi)
        if a.has(n) and a.is_polynomial(n) and all(c.is_Rational for c in Poly(a, n).all_coeffs()):
            found.append(t)
            steps = ilcm(steps, 2 * ilcm(1, *[c.q for c in Poly(a, n).all_coeffs()]))
    return found, int(steps)

def branches(f, n):
    """f for n = 0, 1, 2, … steps apart: a smooth formula for each."""
    found, steps = repeating(f, n)
    if steps == 1:
        return [f]
    if steps > 24:
        raise Trouble('noExact')
    # (−2)ⁿ is (−1)ⁿ · 2ⁿ, and only the sign repeats.
    fixed = lambda p, r: Integer(-1) ** p.exp.subs(n, r) * (-p.base) ** p.exp if p.is_Pow else p.func(p.args[0].subs(n, r))
    return [f.subs({p: fixed(p, r) for p in found}, simultaneous=True) for r in range(steps)]

# ---------- limits of sequences ----------
def limits_agree(f, n, v):
    """Tries far whole numbers."""
    g = numeric(f.subs(with_numbers(f, n)), n)
    v = v.subs(with_numbers(f, n)) if v not in (oo, -oo) else v
    with mpmath.workdps(80):
        values = [g(k) for k in (10 ** 2, 10 ** 4, 10 ** 6, 10 ** 8)]
        if any(t is None for t in values):
            return False
        if v in (oo, -oo):
            return all((t > 0) == (v == oo) for t in values[1:]) and abs(values[3]) > abs(values[1]) * mpmath.mpf('1.0001')
        gaps = [abs(t - mpmath.mpf(N(v, 60))) for t in values]
        return gaps[3] <= gaps[1] * mpmath.mpf('1.001') + mpmath.mpf(10) ** -30 and gaps[3] < 0.2 * max(1, abs(values[3]))

def stirling(f):
    def big(m):
        return sqrt(2 * pi * m) * (m / E) ** m
    f = f.replace(binomial, lambda a, b: factorial(a) / factorial(b) / factorial(a - b))
    return f.replace(lambda e: isinstance(e, factorial), lambda e: big(e.args[0]))

def smooth_limit(f, n):
    """The limit of a formula without repeating parts: a value, ±oo, or None when there is no limit."""
    f = f.doit() if f.has(Sum) else f
    if not f.has(n):
        return f
    X = POSITIVE
    wild = [t for t in f.atoms(*OSCILLATING) if t.args[0].has(n)]
    tries = []
    if f.has(factorial, binomial):
        q = limited(3, lambda: limit(ratio(f, n).subs(n, X), X, oo))
        if q is not None and q.is_number and q.is_extended_nonnegative:
            if q < 1:
                tries.append(lambda: Integer(0))
            elif q > 1:
                tries.append(lambda: oo if numeric(f, n)(200) > 0 else -oo)
        tries.append(lambda: limit(powsimp(expand_log(stirling(f), force=True)).subs(n, X), X, oo))
        tries.append(lambda: limit(simplify(exp(expand_log(log(stirling(f)), force=True))).subs(n, X), X, oo))
    tries.append(lambda: limit(f.subs(n, X), X, oo))
    tries.append(lambda: limit(simplify(f.subs(n, X)), X, oo))
    for run in tries:
        try:
            v = limited(5, run)
        except (NotImplementedError, ValueError, TypeError, AttributeError, RecursionError, ZeroDivisionError):
            continue
        if v is None or v.has(Limit, nan, I, zoo) or v.has(oo, -oo) and v not in (oo, -oo):
            continue
        if isinstance(v, AccumulationBounds) or v.has(AccumulationBounds):
            # Between whole numbers a function may swing although the sequence does not, so numbers decide.
            g = numeric(f.subs(with_numbers(f, n)), n)
            with mpmath.workdps(60):
                spreads = []
                for far in (10 ** 5, 10 ** 9):
                    values = [g(far + k) for k in range(60)]
                    if any(t is None for t in values):
                        raise Trouble('notSure')
                    spreads.append(max(values) - min(values))
            if spreads[1] > 0.05 and spreads[1] > 0.5 * spreads[0]:
                return None
            raise Trouble('noExact')
        v = neat(v) if v not in (oo, -oo) else v
        if limits_agree(f, n, v):
            return v
    raise Trouble('noExact')

def far_limit(f, n):
    """(limit or None, the limits of the branches)"""
    parts = [smooth_limit(b, n) for b in branches(f, n)]
    different = []
    for v in parts:
        if not any(v == u or (v is not None and u is not None and v.is_finite and u.is_finite and simplify(v - u) == 0) for u in different):
            different.append(v)
    return (different[0] if len(different) == 1 else None), different

def ratio(f, n):
    return combsimp(gammasimp(powsimp(simplify(f.subs(n, n + 1) / f)))) if f.has(factorial, binomial) else powsimp(simplify(powsimp(f.subs(n, n + 1) / f, force=True)), force=True)

def first_term(f, n, typed_from):
    """The first number that n may be. It is found when none was typed."""
    mpmath.mp.dps = 60
    g = numeric(f.subs(with_numbers(f, n)), n)
    if typed_from is not None:
        if not typed_from.is_Integer or abs(typed_from) > 10 ** 6:
            raise Trouble('wholeStart')
        first = int(typed_from)
    else:
        first = next((k for k in range(1, 40) if all(g(j) is not None for j in range(k, k + 60))), None)
        if first is None:
            raise Trouble('termsMissing')
    values = [g(j) for j in range(first, first + 200)]
    if any(v is None for v in values):
        raise Trouble('termsMissing')
    return first, values

def of_n(name, n):
    return '%s_{%s}' % (name, tex(n))

def lim_tex(n, body, v):
    return r'\lim_{%s \to \infty} %s = %s' % (tex(n), body, tex(v))

# ---------- sequences ----------
def always(f, n, first):
    """1 when f(n) > 0 for every whole n from first on, −1 when f(n) < 0, 0 when neither. None when not known."""
    f = factor(together(simplify(f)))
    if f == 0:
        return None
    top, under = fraction(f)
    sign_ = 1
    for part in Mul.make_args(top) + Mul.make_args(under):
        b = part.base if part.is_Pow and part.exp.is_Integer else part
        if part.is_positive or b.is_positive:
            continue
        if part.is_negative:
            sign_ = -sign_
            continue
        if not b.is_polynomial(n) or b.free_symbols - {n} or not all(c.is_real for c in Poly(b, n).all_coeffs()):
            return None
        P = Poly(b, n)
        bound = max([first] + [int(floor(r)) + 1 for r in P.nroots(n=20) if abs(im(r)) < 1e-9 and re(r) >= first])
        signs = {int(sign(P.eval(k))) for k in range(first, min(bound, first + 5000) + 2)}
        if len(signs) != 1 or 0 in signs:
            return 0
        if not part.is_Pow or part.exp % 2:
            sign_ *= signs.pop()
    return sign_

def movement(f, n, first, values):
    """(word, proven): growing, falling, constant, or neither."""
    steps = [b - a for a, b in zip(values, values[1:])]
    tiny = mpmath.mpf(10) ** -12
    if not f.has(n):
        return 'seqConstant', True
    up, down = all(s > 0 for s in steps), all(s < 0 for s in steps)
    if up or down:
        proof = None
        try:
            proof = limited(3, lambda: always(f.subs(n, n + 1) - f, n, first))
            if proof is None and all(v > 0 for v in values):
                proof = limited(3, lambda: always(ratio(f, n) - 1, n, first))
            if proof is None:
                slope = limited(3, lambda: simplify(diff(f.subs(n, POSITIVE), POSITIVE)))
                proof = 1 if slope is not None and slope.is_positive else -1 if slope is not None and slope.is_negative else None
        except (NotImplementedError, ValueError, TypeError, AttributeError, PolynomialError):
            pass
        if proof == 0 or (proof is not None and (proof > 0) != up):
            raise Trouble('notSure')
        return ('seqGrows' if up else 'seqFalls'), proof is not None
    late = next((k for k in range(len(steps) - 1, -1, -1) if (steps[k] > 0) != (steps[-1] > 0) or steps[k] == 0), None)
    if late is not None and late < 120 and steps[-1] != 0:
        return ('seqGrowsFrom' if steps[-1] > 0 else 'seqFallsFrom', first + late + 1), False
    return 'seqNeither', True

def number_sequence(q):
    n = index_of(q)
    f = build(q['f'], q['x'])
    first, values = first_term(f, n, build(q['from']) if q.get('from') else None)
    notes, lines = [], []
    shown = []
    for k in range(first, first + 5):
        v = f.subs(n, k)
        v = nsimplify(v) if v.is_Float else simplify(v)
        shown.append(tex(v) if size(v) < 7 else '%.4g' % float(N(v)) if not v.free_symbols else tex(v))
    lines.append({'tex': r',\;\; '.join('a_{%d} = %s' % (first + i, s) for i, s in enumerate(shown)) + r',\;\ldots', 'about': None, 'name': 'firstTerms'})
    v, different = far_limit(f, n)
    if v is not None:
        lines.append(line(r'\lim_{%s \to \infty} %s' % (tex(n), q.get('shown') or bracket(f)), v))
        notes.append(['seqConverges' if v.is_finite else 'seqToInfinity', ''])
    else:
        lines.append({'tex': r'\lim_{%s \to \infty} %s\;\;\nexists' % (tex(n), q.get('shown') or bracket(f)), 'about': None})
        if None not in different:
            notes.append(['seqParts', r',\;\; '.join(tex(d) for d in sorted(different, key=lambda d: float(N(d.subs(with_numbers(f, n)))) if d.is_finite else math.inf if d == oo else -math.inf))])
    if not f.free_symbols - {n}:
        word, proven = movement(f, n, first, values)
        if isinstance(word, tuple):
            notes.append([word[0], '%s = %d' % (tex(n), word[1])])
        else:
            notes.append([word, ''])
        if not proven:
            notes.append(['seenOnly', ''])
        if v is not None and v.is_finite or None not in different and all(d.is_finite for d in different):
            notes.append(['seqBounded', ''])
        elif any(d in (oo, -oo) for d in different if d is not None):
            notes.append(['seqUnbounded', ''])
    plot = None
    if not f.free_symbols - {n}:
        plot = {'terms': [plain_number(t) for t in values], 'first': first, 'limits': [float(N(d)) for d in different if d is not None and d.is_finite], 'converges': v is not None and v.is_finite}
        if v is not None and v.is_finite and v != f:
            steps = [['epsilonMeaning', r'\forall \varepsilon > 0\;\; \exists N:\quad %s > N \;\Rightarrow\; \left|%s%s\right| < \varepsilon' % (tex(n), of_n('a', n), '' if v == 0 else ' - ' + bracket(v) if v.could_extract_minus_sign() or v.is_Add else tex(v))]]
            return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True, 'plot': plot}
    return {'lines': lines, 'notes': notes, 'steps': [], 'checked': True, 'plot': plot}

def plain_number(t):
    try:
        v = float(t)
        return v if math.isfinite(v) and abs(v) < 1e15 else None
    except (OverflowError, TypeError):
        return None

# ---------- does a series converge? ----------
class Verdict:
    """kind: 'absolute', 'conditional' or 'diverges'. steps: the tests, in order."""
    def __init__(self, kind, steps):
        self.kind, self.steps = kind, steps

def positive_series(b, n, steps, name=None):
    """Whether the sum of positive smooth terms b converges. Writes the test down."""
    X, name = POSITIVE, name or of_n('a', n)
    b = powsimp(b)
    after = '%s_{%s+1}' % (name.split('_')[0], tex(n))
    if not b.has(n):
        steps.append(['testTerm', lim_tex(n, name, b)])
        return b == 0
    # A geometric series and 1/nᵖ are known at once.
    q = limited(3, lambda: ratio(b, n))
    if q is not None and not q.has(n):
        steps.append(['testGeometric', r'\frac{%s}{%s} = %s %s 1' % (after, name, tex(q), '<' if q < 1 else r'\ge')])
        return bool(q < 1)
    c, power = b.as_independent(n)
    base = powsimp(power)
    p = -base.exp if base.is_Pow and base.base == n and not base.exp.has(n) else -1 if base == n else None
    if p is not None:
        steps.append(['testPower', r'\sum \frac{1}{%s^{p}},\quad p = %s %s 1' % (tex(n), tex(p), '>' if p > 1 else r'\le')])
        return bool(p > 1)
    # Roots suit (…)ⁿ, ratios suit factorials and powers of numbers.
    if any(t.exp.has(n) and t.base.has(n) for t in b.atoms(Pow)) and not b.has(factorial, binomial):
        v = root_limit(b, n)
        if v is not None and v != 1:
            steps.append(['testRoot', r'\lim_{%s \to \infty} \sqrt[%s]{%s} = %s %s 1' % (tex(n), tex(n), name, tex(v), '<' if v < 1 else '>')])
            return bool(v < 1)
    if b.has(factorial, binomial) or any(t.exp.has(n) for t in b.atoms(Pow)) or b.has(exp):
        v = None
        if q is not None:
            try:
                v = smooth_limit(q, n)
            except Trouble:
                pass
        if v is not None and v != 1:
            steps.append(['testRatio', r'\lim_{%s \to \infty} \frac{%s}{%s} = \lim_{%s \to \infty} %s = %s %s 1' % (tex(n), after, name, tex(n), bracket(factor(q)), tex(v), '<' if v < 1 else '>')])
            return bool(v < 1)
    # How fast the terms fall, next to 1/nᵖ.
    def order():
        u = simplify(-X * diff(stirling(b).subs(n, X), X) / stirling(b).subs(n, X))
        return limit(u, X, oo)
    p = None
    for run in (order, lambda: limit(-expand_log(log(stirling(b).subs(n, X)), force=True) / log(X), X, oo)):
        try:
            p = limited(5, run)
        except (NotImplementedError, ValueError, TypeError, AttributeError, RecursionError):
            continue
        if p is not None and not p.has(AccumulationBounds, Limit, nan, zoo, I) and p.is_extended_real:
            break
        p = None
    if p is None:
        raise Trouble('noTest')
    def compare(s):
        return smooth_limit(b * n ** s, n)
    def tell(s, v):
        steps.append(['testCompare', r'\lim_{%s \to \infty} \frac{%s}{1/%s} = %s,\quad \sum \frac{1}{%s}' % (tex(n), name, tex(n ** s), tex(v), tex(n ** s))])
        steps.append(['compareGood' if s > 1 else 'compareBad', r'p = %s %s 1' % (tex(s), '>' if s > 1 else r'\le')])
    if p == oo:
        v = compare(2)
        if v != 0:
            raise Trouble('notSure')
        tell(Integer(2), v)
        return True
    if p == -oo:
        raise Trouble('notSure')
    v = compare(p)
    if v is not None and v != 0 and v.is_finite:
        tell(p, v)
        return bool(p > 1)
    if p != 1:
        s = (p + 1) / 2
        v = compare(s)
        if not (v == 0 if p > 1 else v == oo):
            raise Trouble('notSure')
        tell(s, v)
        return bool(p > 1)
    if v == oo:
        tell(Integer(1), v)
        return False
    # Close to 1/n, as 1/(n ln²n) is: the integral decides.
    u = b.subs(n, X)
    F, _ = find_antiderivative(u, X) if u.has(X) else (None, None)
    if F is None:
        raise Trouble('noTest')
    F = F.replace(Abs, lambda a: a)
    end = limit(F, X, oo)
    if end.has(Limit, nan, AccumulationBounds, zoo):
        raise Trouble('noTest')
    x = Symbol('x', positive=True)
    steps.append(['testIntegral', r'\int %s \, dx = %s + C,\quad \lim_{x \to \infty} F(x) = %s' % (tex(u.subs(X, x)), tex(F.subs(X, x)), tex(end))])
    return bool(end.is_finite)

def root_limit(b, n):
    X = POSITIVE
    try:
        u = simplify(powsimp(powdenest(expand_power_base(b.subs(n, X), force=True) ** (1 / X), force=True)))
        v = limited(4, lambda: limit(u, X, oo))
        if v is None or v.has(Limit, nan, AccumulationBounds, zoo, I):
            return None
        g = numeric(b, n)
        with mpmath.workdps(40):
            t = mpmath.exp(mpmath.log(abs(g(10 ** 6))) / 10 ** 6)
        return v if v == oo and t > 5 or v.is_finite and abs(t - mpmath.mpf(N(v, 30))) < 0.02 * max(1, t) else None
    except (NotImplementedError, ValueError, TypeError, AttributeError, OverflowError):
        return None

def sign_far(b, n):
    g = numeric(b, n)
    with mpmath.workdps(60):
        values = [g(k) for k in list(range(400, 440)) + [10 ** 4, 10 ** 4 + 1, 10 ** 6]]
    if any(v is None for v in values):
        raise Trouble('notSure')
    return 1 if all(v > 0 for v in values) else -1 if all(v < 0 for v in values) else 0

def falls_far(b, n):
    g = numeric(b, n)
    with mpmath.workdps(60):
        for far in (300, 10 ** 4, 10 ** 6):
            values = [g(far + k) for k in range(12)]
            if any(v is None for v in values) or not all(s > t for s, t in zip(values, values[1:])):
                return False
    return True

def verdict(f, n):
    steps = []
    a = of_n('a', n)
    parts = branches(f, n)
    if all(p == 0 for p in parts):
        return Verdict('absolute', [])
    wild = [t for t in f.atoms(*OSCILLATING) if t.args[0].has(n) and t not in repeating(f, n)[0] and smooth_limit_or_none(t.args[0], n) in (oo, -oo)]
    if wild:
        return wild_verdict(f, n, wild, steps)
    v, different = far_limit(f, n)
    if v != 0:
        steps.append(['testTerm', lim_tex(n, a, v) + r' \ne 0' if v is not None else r'\lim_{%s \to \infty} %s\;\;\nexists' % (tex(n), a)])
        return Verdict('diverges', steps)
    steps.append(['termGoesToZero', lim_tex(n, a, v)])
    if len(parts) == 1:
        s = sign_far(parts[0], n)
        if s == 0:
            raise Trouble('noTest')
        return Verdict('absolute' if positive_series(s * parts[0], n, steps) else 'diverges', steps)
    # The signs change: first without them.
    sizes = []
    for p in parts:
        if p != 0:
            b = simplify(sign_far(p, n) * p)
            if not any(simplify(b - c) == 0 for c in sizes):
                sizes.append(b)
    good, inner = True, []
    for b in sizes:
        mine = []
        good = positive_series(b, n, mine, r'\left|%s\right|' % a if len(sizes) == 1 else None) and good
        inner += mine
    steps.append(['withoutSigns', r'\left|%s\right| = %s' % (a, tex(sizes[0]))] if len(sizes) == 1 else ['withoutSigns', r',\;\; '.join(tex(b) for b in sizes)])
    steps += inner
    if good:
        return Verdict('absolute', steps)
    if all(positive_or_zero(p, n) for p in parts) or all(positive_or_zero(-p, n) for p in parts):
        return Verdict('diverges', steps)
    if len(parts) == 2 and simplify(parts[0] + parts[1]) == 0:
        b = sizes[0]
        if not falls_far(b, n):
            raise Trouble('noTest')
        steps.append(['testLeibniz', r'%s = %s,\quad b_{%s+1} < b_{%s},\quad \lim_{%s \to \infty} b_{%s} = 0' % (of_n('b', n), tex(b), tex(n), tex(n), tex(n), tex(n))])
        return Verdict('conditional', steps)
    # The part that stays after the signs cancel out.
    rest = simplify(sum(parts) / len(parts))
    if rest == 0:
        if not all(falls_far(b, n) for b in sizes):
            raise Trouble('noTest')
        steps.append(['testDirichlet', r'%s \to 0' % (tex(sizes[0]))])
        return Verdict('conditional', steps)
    swings = [simplify(p - rest) for p in parts]
    if all(s == 0 or falls_far(simplify(sign_far(s, n) * s), n) for s in swings):
        mine = []
        fine = positive_series(sign_far(rest, n) * rest, n, mine)
        steps.append(['testSplit', tex(rest)])
        steps += mine
        return Verdict('conditional' if fine else 'diverges', steps)
    raise Trouble('noTest')

def positive_or_zero(p, n):
    return p == 0 or sign_far(p, n) == 1

def smooth_limit_or_none(f, n):
    try:
        return limited(3, lambda: limit(f.subs(n, POSITIVE), POSITIVE, oo))
    except (NotImplementedError, ValueError, TypeError):
        return None

def wild_verdict(f, n, wild, steps):
    """Terms with sin n and the like, which never repeat."""
    a = of_n('a', n)
    if len(wild) != 1:
        raise Trouble('noTest')
    t, u = wild[0], Dummy('u', real=True)
    if t.func not in (sin, cos):
        raise Trouble('noTest')
    g = expand(f.subs(t, u))
    if g.is_polynomial(u) and Poly(g, u).degree() >= 2:
        # Even powers and products are at most as large as with sin n = 1.
        B, A, degree = sum(abs_size(c) for c in Poly(g, u).all_coeffs()), Integer(0), 2
    elif g.is_polynomial(u):
        c = Poly(g, u).all_coeffs()
        B, A, degree = c[0], c[1], 1
    else:
        raise Trouble('noTest')
    if repeating(A, n)[1] > 1 or repeating(B, n)[1] > 1:
        A0, B0 = [abs_size(branches(v, n)[0]) if v != 0 else v for v in (A, B)]
        if any(simplify(abs_size(p) - A0) != 0 for p in branches(A, n)) or any(simplify(abs_size(p) - B0) != 0 for p in branches(B, n)):
            raise Trouble('noTest')
        signs = True
    else:
        A0, B0, signs = abs_size_n(A, n), abs_size_n(B, n), False
    top = simplify(A0 + B0)
    if smooth_limit(top, n) != 0:
        value = smooth_limit(f, n) if not signs else None
        if value is None and not signs:
            steps.append(['testTerm', r'\lim_{%s \to \infty} %s\;\;\nexists' % (tex(n), a)])
            return Verdict('diverges', steps)
        raise Trouble('noTest')
    steps.append(['testBounded', r'\left|%s\right| \le %s' % (a, tex(top))])
    mine = []
    if positive_series(top, n, mine, of_n('b', n)):
        return Verdict('absolute', steps + mine)
    if degree == 1 and not signs:
        arg = t.args[0]
        if A == 0 and arg.is_polynomial(n) and Poly(arg, n).degree() == 1 and falls_far(B0, n):
            c = Poly(arg, n).all_coeffs()[0]
            if not (c / (2 * pi)).is_integer:
                steps[-1] = ['testDirichlet', r'%s \to 0' % tex(B0)]
                return Verdict('converges', steps)
        low = simplify(A0 - B0)
        if low != 0 and sign_far(low, n) == 1:
            mine = []
            if not positive_series(low, n, mine, of_n('b', n)):
                steps[-1] = ['testBelow', r'\left|%s\right| \ge %s' % (a, tex(low))]
                return Verdict('diverges', steps + mine)
    raise Trouble('noTest')

def abs_size(v):
    return -v if v.could_extract_minus_sign() else v

def abs_size_n(v, n):
    return v if v == 0 else sign_far(v, n) * v

# ---------- the sum ----------
def number_sum(f, n, first, kind):
    """The sum as a decimal value, found with plain numbers. None when that is not reliable."""
    parts = branches(f, n)
    g = numeric(f, n)
    with mpmath.workdps(40):
        # Quick ones are simply added.
        total, small = mpmath.mpf(0), 0
        for k in range(first, first + 1500):
            v = g(k)
            if v is None:
                return None
            total += v
            small = small + 1 if abs(v) < mpmath.mpf(10) ** -28 else 0
            if small > 6:
                return total
        if len(parts) == 1 and kind != 'diverges' and not any(t.args[0].has(n) for t in f.atoms(sin, cos) if smooth_limit_or_none(t.args[0], n) in (oo, -oo)):
            # Euler and Maclaurin: the tail is an integral and a few small corrections.
            X, N0 = POSITIVE, 60
            u = f.subs(n, X)
            h = numeric(u, X)
            head = sum((g(k) for k in range(first, N0)), mpmath.mpf(0)) if first < N0 else None
            if head is None:
                return None
            # With x = e^s even slow tails become short.
            tail = mpmath.quad(lambda s: (h(mpmath.exp(s)) or 0) * mpmath.exp(s), [mpmath.log(N0), mpmath.log(N0) + 5, mpmath.log(N0) + 25, mpmath.log(N0) + 100, mpmath.log(N0) + 600], maxdegree=9)
            if mpmath.exp(mpmath.log(N0) + 600) * abs(h(mpmath.exp(mpmath.log(N0) + 600)) or 0) > mpmath.mpf(10) ** -12:
                return None
            d1, d3 = [numeric(diff(u, X, k), X)(N0) for k in (1, 3)]
            return head + tail + h(mpmath.mpf(N0)) / 2 - d1 / 12 + d3 / 720
        if len(parts) > 1 and all(p.is_algebraic_expr(n) or not p.has(*OSCILLATING) for p in parts):
            # Signs that repeat: whole rounds, averaged again and again.
            m = len(parts)
            sums, total = [], mpmath.mpf(0)
            for k in range(first, first + 40 * m * 2):
                total += g(k)
                sums.append(total)
            for _ in range(60 * m if m == 2 else 0):
                sums = [(s + t) / 2 for s, t in zip(sums, sums[1:])]
                if len(sums) < 6:
                    break
            return sums[-1] if m == 2 and abs(sums[-1] - sums[-2]) < mpmath.mpf(10) ** -9 else None
    return None

GOOD_SUMS = (hyper, meijerg, Sum, Piecewise, polylog, lerchphi, Integral, digamma, polygamma, gamma)

def exact_sum(f, n, first):
    k = Symbol(n.name, integer=True)
    f = f.subs(n, k)
    tries = [lambda: summation(f, (k, first, oo)), lambda: summation(apart(f, k), (k, first, oo)), lambda: summation(expand(f), (k, first, oo)), lambda: sum(summation(p, (k, first, oo)) for p in Add.make_args(expand(f)))]
    best = None
    for run in tries:
        try:
            v = limited(5, run)
        except Exception:
            continue
        if v is None or v.has(nan, zoo, oo, -oo, I, Sum, hyper, meijerg, Piecewise, Integral, AccumulationBounds) or v.has(*[polylog, lerchphi, polygamma]):
            try:
                v = simplify(expand_func(v)) if v is not None and not v.has(Sum, Piecewise, nan, zoo, oo) else None
            except Exception:
                v = None
            if v is None or v.has(nan, zoo, oo, I, Sum, hyper, meijerg, Piecewise, Integral, polylog, lerchphi, polygamma, gamma):
                continue
        v = neat(v)
        if best is None or size(v) < size(best):
            best = v
        if size(best) < 12:
            break
    return best if best is not None and size(best) < 30 else None

def number_series(q):
    n = index_of(q)
    f = build(q['f'], q['x'])
    if f.free_symbols - {n}:
        raise Trouble('lettersInSeries')
    first, values = first_term(f, n, build(q['from']) if q.get('from') else None)
    how = verdict(f, n)
    steps, notes = [s for s in how.steps], []
    head = r'\sum_{%s=%d}^{\infty} %s' % (tex(n), first, q.get('shown') or bracket(f))
    lines, total, decimal = [], None, None
    if how.kind == 'diverges':
        parts = branches(f, n)
        grows, shrinks = all(positive_or_zero(p, n) for p in parts), all(positive_or_zero(-p, n) for p in parts)
        lines.append({'tex': head + (r' = \infty' if grows else r' = -\infty' if shrinks else r'\;\;\nexists'), 'about': None})
        notes.append(['seriesDiverges', ''])
    else:
        decimal = limited(9, lambda: number_sum(f, n, first, how.kind))
        exact = exact_sum(f, n, first)
        if exact is not None:
            near_ = decimal
            if near_ is None:
                near_ = rough_sum(f, n, first)
            with mpmath.workdps(30):
                gap = abs(mpmath.mpf(N(exact, 30)) - near_) if near_ is not None else None
            if gap is None or gap > (1e-8 if decimal is not None else 2e-2) * max(1, abs(near_)):
                exact = None
        if exact is not None:
            total = exact
            lines.append(line(head, exact))
        elif decimal is not None:
            lines.append({'tex': head + r' \approx %s' % ('%.7g' % float(decimal)), 'about': None})
            notes.append(['sumNumber', ''])
        else:
            lines.append({'tex': head, 'about': None})
            notes.append(['sumUnknown', ''])
        notes.insert(0, [{'absolute': 'seriesAbsolute', 'conditional': 'seriesConditional', 'converges': 'seriesConverges'}[how.kind] if len(branches(f, n)) > 1 or how.kind != 'absolute' or min(values) < 0 < max(values) else 'seriesConverges', ''])
        # A telescoping sum shows its parts.
        if total is not None and f.is_rational_function(n) and total.is_Rational:
            p = apart(f, n)
            if p.is_Add and p != f:
                steps.append(['testTelescope', '%s = %s' % (tex(f), tex(p))])
    sums, s = [], mpmath.mpf(0)
    for v in values:
        s += v
        sums.append(plain_number(s))
    value = float(N(total)) if total is not None else float(decimal) if decimal is not None else None
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True if total is not None and decimal is not None else None, 'plot': {'terms': [plain_number(v) for v in values], 'sums': sums, 'first': first, 'limits': [value] if value is not None else [], 'converges': how.kind != 'diverges'}}

def rough_sum(f, n, first):
    g = numeric(f, n)
    s = mpmath.mpf(0)
    for k in range(first, first + 3000):
        s += g(k)
    return s

# ---------- power series ----------
def interval_tex(low, high, closed_low=False, closed_high=False):
    return r'\left%s%s;\; %s\right%s' % ('[' if closed_low else '(', tex(low), tex(high), ']' if closed_high else ')')

def power_series(q):
    n = Symbol(next(l for l in ('n', 'k', 'm') if l != q['x']), integer=True, positive=True)
    LETTERS[n.name] = n
    x = symbol(q['x'], q['x'])
    f = build(q['f'], q['x'])
    if not f.has(n) or not f.has(x) or f.free_symbols - {n, x}:
        raise Trouble('needPowerSeries')
    start = build(q['from']) if q.get('from') else None
    # The part with x is (x−a)^(kn+m).
    f = powsimp(powdenest(f, force=True))
    r = limited(5, lambda: simplify(powsimp(combsimp(gammasimp(f.subs(n, n + 1) / f)), force=True)))
    if r is None:
        raise Trouble('needPowerSeries')
    r = factor(r)
    inner, outer = r.as_independent(x, as_Add=False)
    P = outer.as_powers_dict() if outer != 1 else {}
    if not outer.is_polynomial(x) or outer.has(n) or Poly(outer, x).degree() < 1:
        raise Trouble('needPowerSeries')
    P = Poly(outer, x)
    k, zero = P.degree(), roots(P)
    if len(zero) != 1:
        raise Trouble('needPowerSeries')
    a, c = list(zero)[0], P.LC()
    inner = inner * c
    sizes = [simplify(abs_size(b)) for b in branches(inner, n)]
    if any(simplify(b - sizes[0]) != 0 for b in sizes):
        raise Trouble('noTest')
    L = smooth_limit(sizes[0], n)
    if L is None:
        raise Trouble('noTest')
    L = abs(L)
    away = r'\left|%s\right|' % tex(x - a) if a != 0 else r'\left|%s\right|' % tex(x)
    R = oo if L == 0 else Integer(0) if L == oo else neat(L ** Rational(-1, k))
    steps = [['testRatio', r'\lim_{%s \to \infty} \left|\frac{%s}{%s}\right| = %s' % (tex(n), 'u_{%s+1}' % tex(n), of_n('u', n), tex(L) if L in (0, oo) else r'%s%s%s' % (tex(L) + r' \cdot ' if L != 1 else '', away, '^{%d}' % k if k > 1 else '') + ' < 1')]]
    lines, notes = [{'tex': 'R = %s' % tex(R), 'about': about(R) if R != oo else None, 'name': 'seriesRadius'}], []
    low = high = None
    ends = []
    if R == oo:
        lines.append({'tex': r'x \in \left(-\infty;\; \infty\right)'.replace('x', tex(x), 1), 'about': None, 'name': 'convergesFor'})
    elif R == 0:
        lines.append({'tex': '%s = %s' % (tex(x), tex(a)), 'about': None, 'name': 'convergesFor'})
    else:
        low, high = simplify(a - R), simplify(a + R)
        for end in (low, high):
            g = powsimp(simplify(f.subs(x, end)), force=True)
            how = verdict(g, n)
            last = [s for s in how.steps if s[0].startswith('test') or s[0].startswith('compare')]
            steps.append(['atEnd', r'%s = %s:\quad \sum %s' % (tex(x), tex(end), bracket(g))])
            steps += last or how.steps
            steps.append([{'absolute': 'seriesAbsolute', 'conditional': 'seriesConditional', 'converges': 'seriesConverges', 'diverges': 'seriesDiverges'}[how.kind], '%s = %s' % (tex(x), tex(end))])
            ends.append(how.kind != 'diverges')
        lines.append({'tex': r'%s \in %s' % (tex(x), interval_tex(low, high, *ends)), 'about': None, 'name': 'convergesFor'})
    # The function that it adds up to.
    first = None
    for s in ([int(start)] if start is not None and start.is_Integer else [0, 1, 2]):
        if all(numeric(f.subs(x, a + (R if R not in (oo, 0) else 1) / 3), n)(j) is not None for j in range(s, s + 40)):
            first = s
            break
    if first is None:
        raise Trouble('termsMissing')
    S_x, plot = None, None
    if R != 0:
        S_x = power_sum(f, n, x, first, a, R)
        if S_x is not None:
            lines.append({'tex': r'\sum_{%s=%d}^{\infty} %s = %s' % (tex(n), first, q.get('shown') or bracket(f), tex(S_x)), 'about': None, 'name': 'sumOfSeries'})
        else:
            notes.append(['sumUnknown', ''])
        partial, texts = Integer(0), []
        for j in range(first, first + 13):
            partial += f.subs(n, j)
            texts.append(typed(expand(partial)) if a == 0 else typed(partial))
        # The board reads formulas of up to 400 signs.
        fits = next((i for i, t in enumerate(texts) if t is None or len(t) > 380), len(texts))
        texts = texts[:fits]
        if len(texts) > 3:
            plot = {'f': typed(S_x) if S_x is not None else None, 'partial': texts, 'first': first, 'at': float(N(a)), 'R': float(N(R)) if R != oo else None, 'x': x.name}
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True, 'plot': plot}

def power_sum(f, n, x, first, a, R):
    k, z = Symbol(n.name, integer=True), Symbol('z', positive=True)
    span = R if R != oo else Integer(2)
    tries = [lambda: summation(f.subs(n, k), (k, first, oo)), lambda: summation(expand_power_exp(f.subs(n, k)), (k, first, oo)), lambda: summation(f.subs(n, k).subs(x, z + a), (k, first, oo)).subs(z, x - a), lambda: summation(powsimp(f.subs(n, k).subs(x, z + a)), (k, first, oo)).subs(z, x - a)]
    for run in tries:
        try:
            v = limited(6, run)
        except Exception:
            continue
        if v is None:
            continue
        while isinstance(v, Piecewise) or v.has(Piecewise):
            v = v.replace(lambda e: isinstance(e, Piecewise), lambda e: e.args[0][0])
        if v.has(nan, zoo, oo, Sum, hyper, meijerg, lerchphi, polylog, Integral, gamma):
            try:
                v = simplify(hyperexpand(v)) if v.has(hyper) else simplify(expand_func(v))
            except Exception:
                continue
            if v.has(nan, zoo, oo, Sum, hyper, meijerg, lerchphi, polylog, Integral, gamma):
                continue
        v = neat(v)
        # The second check: the sum of many terms at several places.
        good, g = 0, numeric(v, x)
        with mpmath.workdps(30):
            for part in (-0.7, -0.4, 0.3, 0.6):
                at = mpmath.mpf(N(a, 30)) + mpmath.mpf(part) * mpmath.mpf(N(span, 30))
                h = lambdify((n, x), f, 'mpmath')
                try:
                    s = sum(h(mpmath.mpf(j), at) for j in range(first, first + 260))
                except (OverflowError, ZeroDivisionError, ValueError):
                    break
                t = g(at)
                if t is not None and abs(t - s) < 1e-9 * max(1, abs(s)):
                    good += 1
        # √x of a negative x may have no value, but nowhere may the two differ.
        if good >= 4 and size(v) < 40:
            return v
    return None

# ---------- epsilon and delta ----------
def epsilon(q):
    x = symbol(q['x'], q['x'])
    f, a = build(q['f'], q['x']), build(q['at'], q['x'])
    if f.free_symbols - {x} or a.free_symbols or not a.is_finite:
        raise Trouble('numbersOnly')
    left, right = one_side(f, x, a, -1), one_side(f, x, a, 1)
    if 'outside' in (left[0], right[0]):
        raise Trouble('notDefinedNear')
    exists = left[0] == right[0] == 'value' and left[1].is_finite and (left[1] == right[1] or simplify(left[1] - right[1]) == 0)
    head = r'\lim_{%s \to %s} %s' % (tex(x), tex(a), bracket(f))
    near_a = r'\left|%s\right|' % tex(x - a)
    lines, notes, steps = [], [], []
    if exists:
        L = right[1]
        lines.append(line(head, L))
        gap = r'\left|%s - %s\right|' % (tex(f) if not f.is_Add else tex(f), bracket(L) if L.is_Add or L.could_extract_minus_sign() else tex(L)) if L != 0 else r'\left|%s\right|' % tex(f)
        steps.append(['epsilonMeaning', r'\forall \varepsilon > 0\;\; \exists \delta > 0:\quad 0 < %s < \delta \;\Rightarrow\; %s < \varepsilon' % (near_a, gap)])
        k = simplify((f - L) / (x - a))
        if not k.has(x) and k != 0:
            steps.append(['ruleRewrite', r'%s = %s \cdot %s' % (gap, tex(abs(k)), near_a) if abs(k) != 1 else '%s = %s' % (gap, near_a)])
            steps.append(['deltaIs', r'\delta = %s' % (r'\frac{\varepsilon}{%s}' % tex(abs(k)) if abs(k) != 1 else r'\varepsilon')])
        here = f.subs(x, a)
        notes.append(['isContinuous' if here.is_finite and here.is_real and simplify(here - L) == 0 else 'notContinuous', '%s = %s' % (tex(x), tex(a))])
    else:
        for s, (kind, v) in (('^{-}', left), ('^{+}', right)):
            lines.append(line(head.replace(tex(a) + '}', tex(a) + s + '}', 1), v) if kind == 'value' else {'tex': head.replace(tex(a) + '}', tex(a) + s + '}', 1) + r'\;\;\nexists', 'about': None})
        lines.append({'tex': head + r'\;\;\nexists', 'about': None})
        notes.append(['noDeltaWorks', ''])
        steps.append(['epsilonMissing', r'\forall L\;\; \exists \varepsilon > 0\;\; \forall \delta > 0\;\; \exists %s:\quad 0 < %s < \delta,\;\; \left|f(%s) - L\right| \ge \varepsilon' % (tex(x), near_a, tex(x))])
    sides = [float(N(v)) if kind == 'value' and v.is_finite else None for kind, v in (left, right)]
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True, 'plot': {'f': typed(f), 'at': float(N(a)), 'L': float(N(right[1])) if exists else None, 'sides': sides}}

# ---------- the full study of a function ----------
class Study:
    """f on one period, or on the whole line. Points are exact where that is possible."""
    def __init__(self, f, x):
        self.f, self.x, self.by_numbers = f, x, False
        self.T = None
        if f.atoms(*OSCILLATING):
            T = limited(3, lambda: periodicity(f, x))
            if T is None or T == 0 or not T.is_finite:
                raise Trouble('noStudyWaves')
            self.T = simplify(T)
            # The smallest period.
            for part in (2, 3, 5):
                while same_function(f, f.subs(x, x + self.T / part), x) and same_function(f.subs(x, x + self.T / part), f, x):
                    self.T = self.T / part
        self.space = Interval.Ropen(0, self.T) if self.T else S.Reals
        for p in f.atoms(Pow):
            if p.exp.is_Rational and p.exp.q % 2 and p.exp.q > 1 and any(v is not None and v < 0 for v in map(numeric(p.base, x), (-7.3, -2.1, -0.4, 0.3, 1.7, 6.9))):
                raise Trouble('noStudyRoots')
        D = limited(6, lambda: continuous_domain(f, x, self.space))
        self.pieces = [] if D is None else self.split(D)
        self.D = D
        if not self.pieces:
            raise Trouble('noExact')
        self.g = numeric(f, x)

    def split(self, D):
        out = []
        for p in D.args if isinstance(D, Union) else [D]:
            if isinstance(p, Interval):
                out.append(p)
            elif isinstance(p, Complement) and isinstance(p.args[0], Interval) and isinstance(p.args[1], FiniteSet):
                out += self.split(p.args[0] - p.args[1])
            elif not isinstance(p, FiniteSet) and p is not S.EmptySet:
                raise Trouble('noExact')
        return sorted(out, key=lambda i: self.number(i.start))

    def number(self, v):
        return -math.inf if v == -oo else math.inf if v == oo else float(N(v))

    def inside(self, v):
        return any(self.number(p.start) + 1e-12 < self.number(v) < self.number(p.end) - 1e-12 or v == p.start and not p.left_open or v == p.end and not p.right_open for p in self.pieces)

    def span(self, p):
        """A finite window for trying numbers."""
        a, b = self.number(p.start), self.number(p.end)
        return (a if a > -math.inf else min(-60.0, b - 60)), (b if b < math.inf else max(60.0, a + 60))

    def crossings(self, u):
        """Where numbers change their sign, found by looking."""
        g, out = numeric(u, self.x), []
        for p in self.pieces:
            a, b = self.span(p)
            before = None
            for i in range(1, 1500):
                t = a + (b - a) * (i - 0.37) / 1500
                v = g(t)
                if v is None or v == 0:
                    before = None
                    continue
                if before is not None and (v > 0) != (before[1] > 0):
                    out.append((before[0], t))
                before = (t, v)
        return out

    def grouped(self, places):
        """[(points, their value)]. On a period, points with one value stand together."""
        out = []
        for v in sorted(places, key=self.number)[:10]:
            y = self.value(v)
            same = next((g for g in out if self.T and simplify(g[1] - y) == 0), None)
            if same:
                same[0].append(v)
            else:
                out.append(([v], y))
        return out

    def zeros(self, u):
        """All zeros of u in the domain, in order."""
        u = together(u)
        if not u.has(self.x):
            return []
        top = factor(fraction(u)[0])
        found, sure = set(), True
        for part in {p.base if p.is_Pow and p.exp.is_positive else p for p in Mul.make_args(top)}:
            if not part.has(self.x):
                continue
            try:
                roots = limited(5, lambda: solveset(part, self.x, self.space))
            except Exception:
                roots = None
            if roots is S.EmptySet:
                continue
            if roots is not None and self.T and not isinstance(roots, FiniteSet):
                try:
                    roots = FiniteSet(*limited(3, lambda: list(roots), []))
                except Exception:
                    roots = None
            if isinstance(roots, FiniteSet) and all(r.is_number and size(r) < 16 for r in roots):
                found.update(simplify(r) if r.has(log, exp) or size(r) > 6 else r for r in roots)
            else:
                sure = False
                g = numeric(part, self.x)
                for a, b in self.crossings(part):
                    with mpmath.workdps(20):
                        try:
                            found.add(Float(str(mpmath.findroot(g, (a, b), solver='anderson', tol=1e-24)), 15))
                        except (ValueError, ZeroDivisionError, TypeError):
                            raise Trouble('noExact')
        if not sure:
            self.by_numbers = True
        inside = sorted([r for r in found if r.is_real is not False and self.inside(r)], key=self.number)
        for a, b in self.crossings(u):
            # Every change of sign must be known.
            if not any(a - 1e-9 <= self.number(r) <= b + 1e-9 for r in inside):
                raise Trouble('notSure')
        return inside

    def signs(self, u, points):
        """[(interval, sign of u)], the domain cut at the points. Neighbours with one sign are joined."""
        g, out = numeric(u, self.x), []
        for p in self.pieces:
            a, b = self.number(p.start), self.number(p.end)
            cuts = [p.start] + [r for r in points if a + 1e-12 < self.number(r) < b - 1e-12] + [p.end]
            for l, r in zip(cuts, cuts[1:]):
                c, d = self.span(Interval(l, r))
                seen = [g(c + (d - c) * t) for t in (0.013, 0.11, 0.31, 0.5, 0.77, 0.93, 0.991)]
                seen = [v for v in seen if v is not None and v != 0]
                if not seen:
                    out.append([l, r, 0, p])
                    continue
                s = 1 if seen[0] > 0 else -1
                if any((v > 0) != (s > 0) for v in seen):
                    raise Trouble('notSure')
                if out and out[-1][3] is p and out[-1][2] == s:
                    out[-1][1] = r
                else:
                    out.append([l, r, s, p])
        return out

    def around(self, all_):
        """Joins the last and the first part of a period."""
        if self.T and len(all_) > 1 and all_[0][0] == 0 and all_[-1][1] == self.T and all_[0][2] == all_[-1][2] and self.inside(Integer(0)):
            start = all_[-1][0] - self.T
            return [[Float(N(start), 15) if start.has(Float) else start, all_[0][1], all_[0][2], all_[0][3]]] + all_[1:-1]
        return all_

    def write(self, l, r):
        closed = lambda v: v not in (oo, -oo) and (self.inside(v) or self.T and self.inside(v % self.T))
        return r'\left%s%s;\; %s\right%s' % ('[' if closed(l) else '(', self.say(l), self.say(r), ']' if closed(r) else ')')

    def say(self, v):
        return '%.6g' % float(v) if v.is_Float else tex(v)

    def family(self, points):
        """Points as a book lists them: π/4 + πk, or one after the other."""
        if not self.T:
            return r',\;\; '.join(self.say(v) for v in points)
        points = sorted({simplify(v % self.T) if not v.is_Float else v for v in points}, key=self.number)
        step = self.T
        if len(points) > 1 and all(simplify(b - a - self.T / len(points)) == 0 for a, b in zip(points, points[1:])):
            step, points = simplify(self.T / len(points)), points[:1]
        k = '%s k' % tex(step)
        return r',\;\; '.join(k if v == 0 else '%s + %s' % (self.say(v), k) for v in points)

    def value(self, v):
        y = self.f.subs(self.x, v)
        return Float(N(y, 12), 8) if v.is_Float else neat(y)

def equals(*values):
    return r'\approx' if any(v.is_Float for v in values) else '='

def study(q):
    x = symbol(q['x'], q['x'])
    f = build(q['f'], q['x'])
    if f.free_symbols - {x}:
        raise Trouble('numbersOnly')
    if not f.has(x):
        raise Trouble('notClear')
    s = Study(f, x)
    lines, notes = [], []
    plot = {'f': typed(f), 'points': [], 'lines': [], 'period': float(N(s.T)) if s.T else None}
    add = lambda name, text, v=None: lines.append({'tex': text, 'about': v, 'name': name})
    join = lambda all_: r' \cup '.join(all_)
    turns = r' + %s k,\;\; k \in \mathbb{Z}' % tex(s.T) if s.T else ''
    whole_line = len(s.pieces) == 1 and (s.pieces[0] == S.Reals or s.T and s.pieces[0] == s.space)
    if whole_line:
        add('stDomain', r'D(f) = \left(-\infty;\; \infty\right)')
    elif s.T:
        gaps = sorted({v for p in s.pieces for v, open_ in ((p.start, p.left_open), (p.end, p.right_open)) if v != s.T and open_ or v == s.T and not s.inside(Integer(0))} , key=s.number)
        if any(s.number(p.end) - s.number(p.start) <= 0 for p in s.pieces) or abs(sum(s.number(p.end) - s.number(p.start) for p in s.pieces) - s.number(s.T)) > 1e-9:
            add('stDomain', join(s.write(p.start, p.end) for p in s.pieces) + r'\;\;' + turns.replace(' + ', '+ ', 1))
        else:
            add('stDomain', r'%s \ne %s' % (tex(x), s.family([v for v in gaps if v != s.T])))
    else:
        add('stDomain', 'D(f) = ' + join(s.write(p.start, p.end) for p in s.pieces))
    if s.T:
        add('stPeriod', 'T = %s' % tex(s.T), about(s.T))
    # Even or odd.
    mirror = f.subs(x, -x)
    if same_function(f, mirror, x) and same_function(mirror, f, x):
        notes.append(['isEven', ''])
    elif same_function(f, -mirror, x) and same_function(-mirror, f, x):
        notes.append(['isOdd', ''])
    else:
        notes.append(['notEvenOdd', ''])
    # Where it meets the axes.
    zero = s.zeros(f)
    if zero:
        add('stZeros', r'%s %s %s' % (tex(x), equals(*zero[:12]), s.family(zero[:12])))
        plot['points'] += [[s.number(r), 0.0] for r in zero[:12]]
    else:
        add('stZeros', r'\varnothing')
    if s.inside(Integer(0)):
        y = s.value(Integer(0))
        add('stStart', 'f(0) = %s' % tex(y), about(y))
        plot['points'].append([0.0, float(N(y))])
    # Growing, falling, highest and lowest places.
    d = neat(diff(f, x))
    d = d.replace(lambda e: isinstance(e, Derivative), lambda e: e.doit())
    add('derivative', "f'(%s) = %s" % (tex(x), tex(d)))
    turning = sorted(set(s.zeros(d)) | set(corners_of(f, d, s)), key=s.number)
    parts = s.around(s.signs(d, turning))
    for sign_, name in ((1, 'stGrows'), (-1, 'stFalls')):
        mine = [s.write(l, r) for l, r, v, _ in parts if v == sign_]
        if mine:
            add(name, r',\;\; '.join(mine) + (r'\;\;' + turns.replace(' + ', '+ ', 1) if turns and not (len(parts) == 1 and whole_line) else ''))
    flat = [s.write(l, r) for l, r, v, _ in parts if v == 0]
    if flat:
        add('stFlat', r',\;\; '.join(flat))
    highs, lows = [], []
    ring = parts + ([parts[0]] if s.T and s.inside(Integer(0)) and len(parts) > 1 else [])
    for (l, m, a, p), (m2, r, b, p2) in zip(ring, ring[1:]):
        at = m if m == m2 or not s.T else m % s.T
        if a * b == -1 and s.inside(at) and (m == m2 or s.T and simplify((m - m2) / s.T).is_integer):
            (highs if a == 1 else lows).append(at)
    for places, name, word in ((highs, 'stMax', 'max'), (lows, 'stMin', 'min')):
        for together_, y in s.grouped(places):
            add(name, r'%s_{%s} %s %s,\quad f %s %s' % (tex(x), word, equals(*together_), s.family(together_), equals(y), s.say(y)), None if y.is_Float else about(y))
            plot['points'] += [[s.number(v), float(N(y))] for v in together_]
    if not highs and not lows:
        notes.append(['noExtremes', ''])
    # Bending.
    d2 = limited(6, lambda: neat(diff(d, x)))
    if d2 is not None and d2.has(DiracDelta):
        # A jump of the derivative happens only at a corner, and corners are looked at on their own.
        d2 = neat(diff(d, x).replace(DiracDelta, lambda *_: Integer(0)))
    if d2 is not None and d2.is_number and d2 != 0:
        add('secondDerivative', "f''(%s) = %s" % (tex(x), tex(d2)))
        add('stCup' if d2 > 0 else 'stCap', r',\;\; '.join(s.write(p.start, p.end) for p in s.pieces))
    elif d2 is not None and d2.has(x):
        try:
            bends = s.zeros(d2)
            cut = sorted(set(bends) | set(corners_of(f, d, s)), key=s.number)
            curved = s.around(s.signs(d2, cut))
            add('secondDerivative', "f''(%s) = %s" % (tex(x), tex(d2)))
            for sign_, name in ((1, 'stCup'), (-1, 'stCap')):
                mine = [s.write(l, r) for l, r, v, _ in curved if v == sign_]
                if mine:
                    add(name, r',\;\; '.join(mine) + (r'\;\;' + turns.replace(' + ', '+ ', 1) if turns else ''))
            inflections = []
            ring = curved + ([curved[0]] if s.T and s.inside(Integer(0)) and len(curved) > 1 else [])
            for (l, m, a, p), (m2, r, b, p2) in zip(ring, ring[1:]):
                at = m if m == m2 or not s.T else m % s.T
                if a * b == -1 and s.inside(at) and at not in corners_of(f, d, s) and (m == m2 or s.T and simplify((m - m2) / s.T).is_integer):
                    inflections.append(at)
            for together_, y in s.grouped(inflections):
                add('stInflection', r'\left(%s;\; %s\right)' % (s.family(together_), s.say(y)))
                plot['points'] += [[s.number(v), float(N(y))] for v in together_]
        except Trouble as e:
            if str(e) == 'notSure':
                raise
            notes.append(['noBending', ''])
    # Lines that the graph comes close to.
    ends, asymptotes = [], []
    for p in s.pieces:
        for v, open_, way in ((p.start, p.left_open, 1), (p.end, p.right_open, -1)):
            if v in (oo, -oo):
                continue
            if open_ and not (s.T and v == s.T and s.inside(Integer(0))):
                kind, y = one_side(f, x, v, way)
                ends.append((y if kind == 'value' else None, False))
                if y in (oo, -oo) and v not in [t for t, _ in asymptotes]:
                    asymptotes.append((v, None))
    shown = [v for v, _ in asymptotes if not (s.T and v == s.T and any(u == 0 for u, _ in asymptotes))]
    if shown:
        add('stVertical', r'%s = %s' % (tex(x), s.family(shown[:10])))
        plot['lines'] += ['x=%s' % typed(v) for v in shown[:10]]
        if s.T:
            plot['lines'] += ['x=%s' % typed(v - s.T) for v in shown[:5]]
    if not s.T:
        slants = {}
        for v, there in ((oo, s.pieces[-1].end == oo), (-oo, s.pieces[0].start == -oo)):
            if not there:
                continue
            kind, y = one_side(f, x, v, 1)
            ends.append((y if kind == 'value' else None, False))
            if kind != 'value':
                continue
            if y.is_finite:
                slants[v] = y
            else:
                try:
                    k = one_side(f / x, x, v, 1)
                    if k[0] == 'value' and k[1].is_finite and k[1] != 0:
                        b = one_side(f - k[1] * x, x, v, 1)
                        if b[0] == 'value' and b[1].is_finite:
                            slants[v] = k[1] * x + b[1]
                except Trouble:
                    notes.append(['slantUnknown', ''])
        for v, y in slants.items():
            if v == -oo and simplify(slants.get(oo, nan) - y) == 0 or simplify(y - f) == 0:
                continue
            both = simplify(slants.get(-oo, nan) - y) == 0 if v == oo else False
            add('stSlanted' if y.has(x) else 'stLevel', r'y = %s%s' % (tex(y), '' if both else r'\quad \left(%s \to %s\right)' % (tex(x), tex(v))), None if y.has(x) else about(y))
            plot['lines'].append(typed(y))
    # All values: between the turning points and the ends.
    E = values_of(s, turning, parts)
    if E is not None:
        lines.insert(1 if not s.T else 2, {'tex': 'E(f) = %s' % E, 'about': None, 'name': 'stRange'})
    if s.by_numbers:
        notes.append(['foundByNumbers', ''])
    return {'lines': lines, 'notes': notes, 'steps': [], 'checked': True, 'plot': plot}

def corners_of(f, d, s):
    """Places inside the domain where the derivative has no value or jumps, such as 0 for |x|."""
    out = set()
    for a in f.atoms(Abs):
        out.update(s.zeros(a.args[0]))
    under = fraction(together(d))[1]
    if under.has(s.x):
        out.update(s.zeros(under))
    return out

def values_of(s, turning, parts):
    """The set of all values, as text, or None when the ends are not known."""
    pieces = []
    for p in s.pieces:
        cuts = [p.start] + [v for v in turning if s.number(p.start) + 1e-12 < s.number(v) < s.number(p.end) - 1e-12] + [p.end]
        here = []
        for v, way in [(cuts[0], 1)] + [(c, 0) for c in cuts[1:-1]] + [(cuts[-1], -1)]:
            if way == 0 or v not in (oo, -oo) and s.inside(v):
                here.append((s.value(v), True))
            else:
                try:
                    kind, y = one_side(s.f, s.x, v, way if v not in (oo, -oo) else 1)
                except Trouble:
                    return None
                if kind != 'value':
                    return None
                here.append((y, False))
        if any(y.is_Float for y, _ in here):
            return None
        low, high = min(here, key=lambda t: (s.number(t[0]), not t[1])), max(here, key=lambda t: (s.number(t[0]), t[1]))
        pieces.append(Interval(low[0], high[0], not low[1], not high[1]) if low[0] != high[0] else FiniteSet(low[0]))
    all_ = Union(*pieces)
    show = lambda p: r'\left\{%s\right\}' % tex(p.args[0]) if isinstance(p, FiniteSet) and len(p.args) == 1 else r'\left%s%s;\; %s\right%s' % ('(' if p.left_open else '[', tex(p.start), tex(p.end), ')' if p.right_open else ']')
    if isinstance(all_, FiniteSet) and len(all_) > 1:
        return r'\left\{%s\right\}' % r';\; '.join(tex(v) for v in sorted(all_.args, key=s.number))
    # Every tried value must lie in it.
    for p in s.pieces:
        a, b = s.span(p)
        for i in range(1, 80):
            v = s.g(a + (b - a) * (i - 0.4) / 80)
            if v is not None and not any(s.number(t.inf) - 1e-9 * max(1, abs(v)) <= v <= s.number(t.sup) + 1e-9 * max(1, abs(v)) for t in (all_.args if isinstance(all_, Union) else [all_])):
                raise Trouble('notSure')
    return r' \cup '.join(show(p) for p in (sorted(all_.args, key=lambda t: s.number(t.inf)) if isinstance(all_, Union) else [all_]))

TASKS.update({'sequence': number_sequence, 'series': number_series, 'power': power_series, 'epsilon': epsilon, 'study': study})
