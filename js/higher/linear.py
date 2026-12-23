# Exact linear algebra for the board. It is read after calculus.py and uses its tools.
# Matrices come as lists of rows of trees. Answers look like those of calculus.py.
from sympy.matrices.exceptions import NonSquareMatrixError
from sympy.solvers.solveset import linear_eq_to_matrix, NonlinearError

def matrix(rows):
    if not rows or any(len(r) != len(rows[0]) for r in rows):
        raise Trouble('notClear')
    M = Matrix([[build(v, '*') for v in r] for r in rows])
    if M.has(oo, -oo, zoo, nan):
        raise Trouble('notClear')
    return M

def tidy(v):
    v = nsimplify(v) if v.is_Float else v
    if v.is_Rational:
        return v
    if v.free_symbols:
        return factor(simplify(v))
    return radsimp(simplify(v))

def grid(M, bar=None):
    """A matrix in round brackets, with a line before column number bar."""
    n = M.cols
    shape = 'c' * n if bar is None else 'c' * bar + '|' + 'c' * (n - bar)
    gap = r' \\[5pt] ' if any('frac' in tex(v) for v in M) else r' \\ '
    return r'\left(\begin{array}{%s}%s\end{array}\right)' % (shape, gap.join(' & '.join(tex(v) for v in M.row(i)) for i in range(M.rows)))

def times(v):
    """A number in front of a row: 3, −½, (a−1)."""
    return '' if v == 1 else '-' if v == -1 else bracket(v) if v.is_Add else tex(v)

def check_numbers(M):
    """Numbers in place of letters, for the second check."""
    return with_numbers(sum(M.free_symbols, Integer(0)), Symbol('unused'))

# ---------- row reduction ----------
def choose(M, r, c):
    """The row whose pivot makes the easiest numbers."""
    def cost(i):
        v = M[i, c]
        return (bool(v.free_symbols), v not in (1, -1), not v.is_Integer, abs(float(N(v))) if not v.free_symbols else size(v), i)
    rows = [i for i in range(r, M.rows) if M[i, c] != 0]
    return min(rows, key=cost) if rows else None

def eliminate(M, steps, bar=None, full=True, swaps=None):
    """Brings M to echelon form, and to the reduced one when full. Writes every step down.
    Gives (echelon form, reduced form, pivot columns, pivots)."""
    M, width, r, columns, pivots = M.applyfunc(tidy), M.cols if bar is None else bar, 0, [], []
    show = lambda word, what: steps.append([word, r'%s \quad\Rightarrow\quad %s' % (r',\;\;'.join(what), grid(M, bar))])
    for c in range(width):
        if r == M.rows:
            break
        i = choose(M, r, c)
        if i is None:
            continue
        if i != r:
            M.row_swap(i, r)
            if swaps is not None:
                swaps.append((r, i))
            show('rowSwap', [r'R_{%d} \leftrightarrow R_{%d}' % (r + 1, i + 1)])
        p, what = M[r, c], []
        for k in range(r + 1, M.rows):
            if M[k, c] != 0:
                q = tidy(M[k, c] / p)
                M[k, :] = (M[k, :] - q * M[r, :]).applyfunc(tidy)
                what.append(r'R_{%d} %s %s R_{%d}' % (k + 1, '+' if q.could_extract_minus_sign() else '-', times(-q if q.could_extract_minus_sign() else q), r + 1))
        if what:
            show('rowClear', what)
        columns.append(c)
        pivots.append(p)
        r += 1
    echelon = M.copy()
    if full:
        for r in reversed(range(len(columns))):
            c, p, what = columns[r], M[r, columns[r]], []
            if p != 1:
                M[r, :] = (M[r, :] / p).applyfunc(tidy)
                show('rowScale', [r'R_{%d} : %s' % (r + 1, bracket(p))])
            for k in range(r):
                if M[k, c] != 0:
                    q = M[k, c]
                    M[k, :] = (M[k, :] - q * M[r, :]).applyfunc(tidy)
                    what.append(r'R_{%d} %s %s R_{%d}' % (k + 1, '+' if q.could_extract_minus_sign() else '-', times(-q if q.could_extract_minus_sign() else q), r + 1))
            if what:
                show('rowAbove', what)
    return echelon, M, columns, pivots

def special_values(pivots, M):
    """Values of the only letter at which some pivot is zero, so that the answer may change there."""
    letters = sorted(M.free_symbols, key=str)
    if len(letters) != 1:
        return None, []
    a, found = letters[0], set()
    fits = lambda v: not M.subs(a, v).has(zoo, nan, oo)
    for p in pivots:
        if p.free_symbols:
            for part in fraction(together(p)):
                if part.has(a):
                    try:
                        values = solve(part, a)
                    except NotImplementedError:
                        return None, []
                    # Values that can't be told apart from complex ones: the condition is written instead.
                    if any(v.is_real is None or size(v) > 14 for v in values):
                        return None, []
                    found.update(v for v in values if v.is_real and fits(v))
    return a, sorted(found, key=lambda v: float(N(v)))

def not_equal(a, values):
    return r'%s \ne %s:\quad ' % (tex(a), r',\; '.join(tex(v) for v in values)) if values else ''

def conditions(pivots, notes):
    parts = sorted({tex(factor(p)) for p in pivots if p.free_symbols})
    if parts:
        notes.append(['whenNotZero', r',\;\; '.join(r'%s \ne 0' % p for p in parts)])

def kernel(R, columns, names=None):
    free, basis = [c for c in range(R.cols) if c not in columns], []
    for f in free:
        v = zeros(R.cols, 1)
        v[f] = 1
        for r, c in enumerate(columns):
            v[c] = tidy(-R[r, f])
        basis.append(clear(v))
    return basis

def reduce_task(q):
    M, steps, notes = matrix(q['A']), [], []
    E, R, columns, pivots = eliminate(M, steps)
    lines = [{'tex': r'%s \;\sim\; %s' % (grid(M), grid(E)), 'about': None, 'name': 'echelon'}]
    if R != E:
        lines.append({'tex': grid(R), 'about': None, 'name': 'reducedForm'})
    a, special = special_values(pivots, M)
    rank = lambda k: r'\operatorname{rank} A = %d' % k
    cases = [(v, M.subs(a, v).applyfunc(tidy).rank()) for v in special]
    cases = [(v, k) for v, k in cases if k != len(columns)]
    lines.append({'tex': not_equal(a, [v for v, k in cases]) + rank(len(columns)), 'about': None})
    for v, k in cases:
        lines.append({'tex': r'%s = %s:\quad %s' % (tex(a), tex(v), rank(k)), 'about': None})
    if a is None:
        conditions(pivots, notes)
    basis = kernel(R, columns)
    if basis and not M.free_symbols:
        lines.append({'tex': r'\operatorname{Ker} A = \left\langle %s \right\rangle' % r',\;'.join(grid(v) for v in basis), 'about': None, 'name': 'kernelBasis'})
        if any(any(tidy(w) != 0 for w in M * v) for v in basis):
            raise Trouble('notSure')
    if M.subs(check_numbers(M)).rank() != len(columns):
        raise Trouble('notSure')
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True, 'plot': plane(M)}

# ---------- determinant and inverse ----------
def square(M):
    if M.rows != M.cols:
        raise Trouble('needSquare')

def bars_grid(M):
    return grid(M).replace(r'\left(', r'\left|', 1)[:-len(r'\right)')] + r'\right|'

def determinant(q):
    M, steps, notes = matrix(q['A']), [], []
    square(M)
    n, value = M.rows, tidy(M.det(method='berkowitz'))
    pick = lambda *cells: r' \cdot '.join(bracket(M[i, j]) for i, j in cells)
    if n == 2:
        steps.append(['detTwo', r'%s = %s - %s = %s' % (bars_grid(M), pick((0, 0), (1, 1)), pick((0, 1), (1, 0)), tex(value))])
    elif n == 3:
        plus = [pick((0, i), (1, (i + 1) % 3), (2, (i + 2) % 3)) for i in range(3)]
        minus = [pick((0, i), (1, (i + 2) % 3), (2, (i + 1) % 3)) for i in range(3)]
        steps.append(['detThree', r'\begin{aligned} & %s \\ & - %s \end{aligned}' % (' + '.join(plus), ' - '.join(minus))])
        # The products themselves, before they are added up.
        amounts = [tidy(M[0, i] * M[1, (i + 1) % 3] * M[2, (i + 2) % 3]) for i in range(3)] + [tidy(-M[0, i] * M[1, (i + 2) % 3] * M[2, (i + 1) % 3]) for i in range(3)]
        shown = ''
        for v in amounts:
            text = tex(v)
            shown += text if not shown else (' - ' + tex(-v) if v.could_extract_minus_sign() and not v.is_Add else ' + ' + (bracket(v) if v.is_Add else text))
        steps.append(['ruleTogether', '%s = %s' % (shown, tex(value))])
    elif n > 3 and not M.free_symbols:
        swaps, mine = [], []
        E, _, columns, pivots = eliminate(M, mine, full=False, swaps=swaps)
        steps += mine
        if len(columns) == n:
            product = prod([E[i, i] for i in range(n)])
            if tidy(product * (-1) ** len(swaps)) != value:
                raise Trouble('notSure')
            steps.append(['detDiagonal', r'%s%s = %s' % ('' if not swaps else r'(-1)^{%d} \cdot ' % len(swaps), r' \cdot '.join(bracket(E[i, i]) for i in range(n)), tex(value))])
        else:
            steps.append(['detZeroRow', r'\det A = 0'])
    put = check_numbers(M)
    with mpmath.workdps(30):
        other = mpmath.det(mpmath.matrix([[mpmath.mpf(N(v, 30)) for v in M.subs(put).row(i)] for i in range(n)]))
        if abs(other - mpmath.mpf(N(value.subs(put), 30))) > mpmath.mpf(10) ** -15 * max(1, abs(other)):
            raise Trouble('notSure')
    if value == 0:
        notes.append(['detZero', ''])
    letters = sorted(M.free_symbols, key=str)
    lines = [line(r'\det A = %s' % bars_grid(M), value)]
    if len(letters) == 1 and value.free_symbols:
        zero = [v for v in solve(value, letters[0]) if v.is_real and size(v) < 14]
        if zero:
            notes.append(['detZeroWhen', r',\; '.join('%s = %s' % (tex(letters[0]), tex(v)) for v in zero)])
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True, 'plot': plane(M)}

def inverse(q):
    M, steps, notes = matrix(q['A']), [], []
    square(M)
    n = M.rows
    if tidy(M.det(method='berkowitz')) == 0:
        raise Trouble('noInverse')
    E, R, columns, pivots = eliminate(M.row_join(eye(n)), steps, bar=n)
    B = R[:, n:]
    if (M * B - eye(n)).applyfunc(tidy) != zeros(n):
        raise Trouble('notSure')
    steps.insert(0, ['writeUnit', grid(M.row_join(eye(n)), n)])
    if M.free_symbols:
        notes.append(['whenNotZero', r'%s \ne 0' % tex(tidy(M.det(method='berkowitz')))])
    # A common number is taken out, so that whole numbers stay inside.
    lines = [{'tex': 'A^{-1} = %s' % grid(B), 'about': None}]
    if not M.free_symbols and all(v.is_Rational for v in B):
        d = ilcm(*[v.q for v in B])
        if d > 1:
            lines[0]['tex'] += r' = \frac{1}{%d}%s' % (d, grid(B * d))
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True, 'plot': plane(M, B)}

# ---------- two matrices ----------
def combine(q):
    A, op = matrix(q['A']), q.get('op') or 'times'
    steps, notes = [], []
    if op == 'turn':
        return {'lines': [{'tex': 'A^{T} = %s' % grid(A.T), 'about': None}], 'notes': [], 'steps': [], 'checked': None, 'plot': None}
    if op == 'power':
        square(A)
        n = build(q['n'], '*') if q.get('n') else Integer(2)
        if n.is_Integer:
            if abs(n) > 60:
                raise Trouble('tooLarge')
            if n < 0 and tidy(A.det(method='berkowitz')) == 0:
                raise Trouble('noInverse')
            B = (A ** int(n)).applyfunc(tidy)
            if 2 <= n <= 5:
                P = A
                for k in range(2, int(n) + 1):
                    P = (P * A).applyfunc(tidy)
                    steps.append(['ruleTogether' if k == n else 'becomes', 'A^{%d} = %s' % (k, grid(P))])
                if P != B:
                    raise Trouble('notSure')
        elif n.is_Symbol and not A.free_symbols:
            whole_n = Symbol(n.name, integer=True, positive=True)
            B = power_n(A, whole_n)
            for k in range(1, 5):
                if (B.subs(whole_n, k) - A ** k).applyfunc(simplify) != zeros(A.rows):
                    raise Trouble('notSure')
            notes.append(['wholeNumber', tex(n)])
        else:
            raise Trouble('notClear')
        return {'lines': [{'tex': 'A^{%s} = %s' % (tex(n), grid(B)), 'about': None}], 'notes': notes, 'steps': steps, 'checked': True, 'plot': plane(B) if n.is_Integer else None}
    B = matrix(q['B'])
    if op in ('plus', 'minus'):
        if A.shape != B.shape:
            raise Trouble('sameSize')
        C = (A + B if op == 'plus' else A - B).applyfunc(tidy)
        sign_ = '+' if op == 'plus' else '-'
        return {'lines': [{'tex': r'%s %s %s = %s' % (grid(A), sign_, grid(B), grid(C)), 'about': None}], 'notes': [], 'steps': [], 'checked': None, 'plot': None}
    if A.cols != B.rows:
        raise Trouble('cannotMultiply')
    C = (A * B).applyfunc(tidy)
    if C.rows * C.cols <= 9 and A.cols <= 4:
        for i in range(C.rows):
            for j in range(C.cols):
                steps.append(['rowTimesColumn', 'c_{%d%d} = %s = %s' % (i + 1, j + 1, ' + '.join(r'%s \cdot %s' % (bracket(A[i, k]), bracket(B[k, j])) for k in range(A.cols)), tex(C[i, j]))])
    if A.shape == B.shape and A.rows == A.cols:
        notes.append(['theyCommute' if (B * A).applyfunc(tidy) == C else 'orderMatters', ''])
    return {'lines': [{'tex': r'%s \cdot %s = %s' % (grid(A), grid(B), grid(C)), 'about': None}], 'notes': notes, 'steps': steps, 'checked': None, 'plot': None}

def power_n(A, n):
    """A to the power n: a sum over the eigenvalues where that is possible, which reads best."""
    values = roots(Poly(A.charpoly(Symbol('lambda')).as_expr(), Symbol('lambda')))
    if len(values) == A.rows and all(v != 0 and size(v) < 12 for v in values):
        total = zeros(A.rows)
        for v in values:
            Z = eye(A.rows)
            for w in values:
                if w != v:
                    Z = (Z * (A - w * eye(A.rows)) / (v - w)).applyfunc(lambda e: radsimp(simplify(e)))
            total += Z.applyfunc(lambda e: e * v ** n)
        return total
    return (A ** n).applyfunc(simplify)

# ---------- eigenvalues ----------
def eigen(q):
    A, steps, notes = matrix(q['A']), [], []
    square(A)
    n, l = A.rows, Symbol('lambda')
    p = A.charpoly(l).as_expr() * (-1) ** n
    p = Poly(expand(p), l).as_expr()
    if n <= 4:
        steps.append(['charPoly', r'\det\left(A - \lambda E\right) = %s = %s' % (bars_grid(A - l * eye(n)), tex(p))])
    values = roots(Poly(p, l))
    exact = sum(values.values()) == n and all(size(v) < 16 for v in values)
    if A.free_symbols and not exact:
        raise Trouble('noExact')
    lines, vectors = [], []
    if exact:
        values = sorted(values.items(), key=lambda t: (complex(N(t[0].subs(check_numbers(A)))).real, complex(N(t[0].subs(check_numbers(A)))).imag))
        if factor(p) != p:
            steps.append(['ruleRewrite', '%s = 0' % tex(factor(p))])
        shown = []
        for i, (v, many) in enumerate(values):
            v = tidy(v) if v.is_real else simplify(v)
            basis = [clear(w) for w in (A - v * eye(n)).applyfunc(simplify).nullspace(simplify=True)]
            for w in basis:
                if (A * w - v * w).applyfunc(lambda e: simplify(expand(e))) != zeros(n, 1):
                    raise Trouble('notSure')
            if not basis:
                raise Trouble('notSure')
            name = r'\lambda_{%d}' % (i + 1) if len(values) > 1 else r'\lambda'
            text = r'%s = %s%s:\quad %s' % (name, tex(v), r'\;(\times %d)' % many if many > 1 else '', r',\;'.join('%s = %s' % ('v' if len(basis) == 1 and len(values) == 1 else 'v_{%d}' % (len(shown) + k + 1), grid(w)) for k, w in enumerate(basis)))
            shown += [(v, w) for w in basis]
            lines.append({'tex': text, 'about': about(v)})
            if n <= 4:
                steps.append(['eigenSolve', r'\left(A %s E\right)v = %s\,v = 0' % ('+ ' + times(-v) if v.could_extract_minus_sign() else '- ' + times(v) if v != 0 else '- 0', grid((A - v * eye(n)).applyfunc(simplify)))])
        vectors = shown
        if any(v.is_real is False for v, _ in values):
            notes.append(['complexValues', ''])
        if len(shown) == n:
            P = Matrix.hstack(*[w for _, w in shown])
            D = diag(*[v for v, _ in shown])
            lines.append({'tex': r'A = P D P^{-1},\quad P = %s,\quad D = %s' % (grid(P), grid(D)), 'about': None, 'name': 'diagonalForm'})
        else:
            notes.append(['notDiagonal', ''])
            if all(v.is_Rational for v in A) and all(v.is_Rational for v, _ in values):
                P, J = A.jordan_form()
                if (P * J - A * P).applyfunc(simplify) != zeros(n):
                    raise Trouble('notSure')
                lines.append({'tex': r'A = P J P^{-1},\quad P = %s,\quad J = %s' % (grid(P), grid(J)), 'about': None, 'name': 'jordanForm'})
    else:
        notes.append(['onlyNumbers', ''])
        with mpmath.workdps(30):
            E, V = mpmath.eig(mpmath.matrix([[mpmath.mpf(N(v, 30)) for v in A.row(i)] for i in range(n)]))
            total = sum(E)
            if abs(total - mpmath.mpf(N(A.trace(), 30))) > 1e-15 * max(1, abs(total)):
                raise Trouble('notSure')
            for i in sorted(range(n), key=lambda i: (float(mpmath.re(E[i])), float(mpmath.im(E[i])))):
                column = [V[k, i] for k in range(n)]
                big = max(column, key=abs)
                column = [c / big for c in column]
                say = lambda c: Float(round(float(mpmath.re(c)), 5)) + I * Float(round(float(mpmath.im(c)), 5)) if abs(mpmath.im(c)) > 1e-12 else Float(round(float(mpmath.re(c)), 5))
                text = lambda c: tex(say(c)) if abs(mpmath.im(c)) > 1e-12 else '%.6g' % float(mpmath.re(c))
                lines.append({'tex': r'\lambda_{%d} \approx %s:\quad v_{%d} \approx \left(\begin{array}{c}%s\end{array}\right)' % (len(lines) + 1, text(E[i]), len(lines) + 1, r' \\ '.join(text(c) for c in column)), 'about': None})
            if any(abs(mpmath.im(e)) > 1e-12 for e in E):
                notes.append(['complexValues', ''])
    if A.is_symmetric() and not A.free_symbols:
        notes.append(['symmetricMatrix', ''])
    lines_real = [[float(N(w[0])), float(N(w[1]))] for v, w in vectors if n == 2 and v.is_real and all(c.is_real for c in w)] if n == 2 and not A.free_symbols else []
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True, 'plot': plane(A, None, lines_real)}

def clear(w):
    """The same direction with whole numbers."""
    w = w.applyfunc(lambda v: radsimp(simplify(v)))
    if all(v.is_Rational for v in w):
        w = w * ilcm(*[v.q for v in w])
        g = igcd(*[int(v) for v in w])
        w = w / g if g else w
        first = next(v for v in reversed(list(w)) if v != 0)
        return -w if first < 0 else w
    if w.free_symbols:
        d = ilcm(1, 1)
        for v in w:
            d = lcm(d, fraction(together(v))[1])
        return (w * d).applyfunc(lambda v: factor(simplify(v)))
    return w

def plane(M, other=None, directions=()):
    """What the picture of a matrix moving the plane needs."""
    if M.shape != (2, 2) or M.free_symbols or not all(v.is_real for v in M):
        return None
    out = {'map': [float(N(v)) for v in M], 'det': float(N(M.det())), 'directions': list(directions)}
    if other is not None:
        out['back'] = [float(N(v)) for v in other]
    return out

# ---------- systems of equations ----------
UNKNOWNS = ['x', 'y', 'z', 't', 'u', 'v', 'w']

def solution(M, names):
    """Solves an augmented matrix without steps: ('one' | 'none' | 'many', values, free unknowns)."""
    E, R, columns, pivots = eliminate(M, [], bar=len(names))
    return read_solution(R, columns, names) + (pivots,)

def read_solution(R, columns, names):
    n = len(names)
    if any(R[i, n] != 0 for i in range(len(columns), R.rows)):
        return 'none', None, []
    free = [names[c] for c in range(n) if c not in columns]
    values = {x: x for x in free}
    for r, c in enumerate(columns):
        values[names[c]] = tidy(R[r, n]) - sum((R[r, k] * names[k] for k in range(n) if k not in columns), Integer(0))
    return ('many' if free else 'one'), values, free

def write_solution(kind, values, names, free):
    if kind == 'none':
        return r'\varnothing'
    body = [r'%s = %s' % (tex(x), tex(values[x])) if x not in free else r'%s \in \mathbb{R}' % tex(x) for x in names]
    return r'\left\{\begin{array}{l}%s\end{array}\right.' % r' \\ '.join(body)

def system(q):
    sides = [(build(a, '*'), build(b, '*')) for a, b in q['equations']]
    letters = sorted(set().union(*[a.free_symbols | b.free_symbols for a, b in sides]), key=str)
    if q.get('unknowns'):
        names = [Symbol(u, real=True) for u in q['unknowns']]
    else:
        names = [s for s in letters if '_' in s.name and s.name[0] in UNKNOWNS] or [s for s in letters if s.name in UNKNOWNS] or letters
        names.sort(key=lambda s: (UNKNOWNS.index(s.name[0]) if s.name[0] in UNKNOWNS else 99, s.name[0], int(s.name.split('_')[1]) if '_' in s.name else 0))
    if not names:
        raise Trouble('notClear')
    try:
        A, b = linear_eq_to_matrix([a - c for a, c in sides], names)
    except NonlinearError:
        raise Trouble('notLinear')
    M, steps, notes = A.row_join(b), [], []
    n = len(names)
    steps.append(['writeSystem', grid(M, n)])
    E, R, columns, pivots = eliminate(M, steps, bar=n)
    kind, values, free = read_solution(R, columns, names)
    for x_ in () if kind == 'none' else sides:
        if simplify(expand((x_[0] - x_[1]).subs(values, simultaneous=True))) != 0:
            raise Trouble('notSure')
    if kind == 'none' and M.subs(check_numbers(M)).rank() == A.subs(check_numbers(M)).rank():
        raise Trouble('notSure')
    a, special = special_values(pivots + ([R[i, n] for i in range(len(columns), R.rows) if R[i, n] != 0] if kind == 'none' else []), M)
    lines, cases = [], []
    for v in special:
        k, vals, fr, _ = solution(M.subs(a, v), names)
        same = k == kind and fr == free and (k == 'none' or all(simplify(values[x].subs(a, v) - vals[x]) == 0 for x in names if not values[x].subs(a, v).has(zoo, nan)) and not any(values[x].subs(a, v).has(zoo, nan) for x in names))
        if not same:
            cases.append((v, k, vals, fr))
    lines.append({'tex': not_equal(a, [c[0] for c in cases]) + write_solution(kind, values, names, free), 'about': None})
    for v, k, vals, fr in cases:
        lines.append({'tex': r'%s = %s:\quad %s' % (tex(a), tex(v), write_solution(k, vals, names, fr)), 'about': None})
    if a is None:
        conditions(pivots, notes)
    if not cases:
        notes.append([{'one': 'oneSolution', 'none': 'noSolutions', 'many': 'manySolutions'}[kind], ''])
    if kind == 'none' and not cases:
        steps.append(['contradiction', '0 = %s' % tex(next(R[i, n] for i in range(len(columns), R.rows) if R[i, n] != 0))])
    plot = None
    if n == 2 and not M.free_symbols and M.rows <= 6:
        X, texts, cuts = Symbol('x', real=True), [], []
        for i in range(M.rows):
            p, q_, c = M.row(i)
            if q_ != 0:
                texts.append('y=' + typed(expand((c - p * X) / q_)))
            elif p != 0:
                texts.append('x=' + typed(c / p))
                cuts.append(float(N(c / p)))
        plot = {'lines': texts, 'cuts': cuts, 'names': [str(x) for x in names], 'point': [float(N(values[x])) for x in names] if kind == 'one' else None}
    elif n == 3 and not M.free_symbols and M.rows <= 5 and all(any(M[i, j] != 0 for j in range(3)) for i in range(M.rows)):
        plot = {'planes': [[float(N(v)) for v in M.row(i)] for i in range(M.rows)], 'names': [str(x) for x in names], 'point': [float(N(values[x])) for x in names] if kind == 'one' else None}
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': True, 'plot': plot}

# ---------- vectors ----------
def vectors(q):
    a, b = matrix([q['a']]).T, matrix([q['b']]).T if q.get('b') else None
    n = a.rows
    if b is not None and b.rows != n:
        raise Trouble('sameLength')
    row = lambda v: r'\left(%s\right)' % r';\, '.join(tex(c) for c in v)
    long = lambda v: tidy(sqrt(sum(c ** 2 for c in v)))
    root = lambda v: r'\sqrt{%s}' % ' + '.join(r'%s^{2}' % (bracket(c) if c.is_Integer or c.is_Symbol else r'\left(%s\right)' % tex(c)) for c in v)
    lines, notes, steps = [line(r'\left|\vec{a}\right|', long(a))], [], [['vectorLength', r'\left|\vec{a}\right| = %s = %s' % (root(a), tex(long(a)))]]
    if b is not None:
        lines.append(line(r'\left|\vec{b}\right|', long(b)))
        steps.append(['vectorLength', r'\left|\vec{b}\right| = %s = %s' % (root(b), tex(long(b)))])
        dot_ = tidy(sum(a[i] * b[i] for i in range(n)))
        lines.append(line(r'\vec{a} \cdot \vec{b}', dot_))
        steps.append(['vectorDot', r'\vec{a} \cdot \vec{b} = %s = %s' % (' + '.join(r'%s \cdot %s' % (bracket(a[i]), bracket(b[i])) for i in range(n)), tex(dot_))])
        if long(a) != 0 and long(b) != 0:
            c = tidy(dot_ / (long(a) * long(b)))
            steps.append(['vectorAngle', r'\cos\varphi = \frac{\vec{a} \cdot \vec{b}}{\left|\vec{a}\right| \cdot \left|\vec{b}\right|} = %s' % tex(c)])
            if not c.free_symbols:
                angle = acos(c)
                degrees = mpmath.degrees(mpmath.acos(max(-1, min(1, mpmath.mpf(N(c, 20))))))
                lines.append({'tex': r'\varphi = %s %s %s^{\circ}' % (tex(angle), '=' if (angle * 180 / pi).is_Rational else r'\approx', '%.6g' % degrees), 'about': None})
            if dot_ == 0:
                notes.append(['perpendicular', ''])
            elif Matrix.hstack(a, b).rank() == 1:
                notes.append(['parallelVectors', ''])
            lines.append({'tex': r'\operatorname{pr}_{\vec{b}}\,\vec{a} = \frac{\vec{a} \cdot \vec{b}}{\left|\vec{b}\right|^{2}}\,\vec{b} = %s' % row([tidy(dot_ / long(b) ** 2 * v) for v in b]), 'about': None, 'name': 'projection'})
        if n == 3:
            c = a.cross(b).applyfunc(tidy)
            if tidy(c.dot(a)) != 0 or tidy(c.dot(b)) != 0:
                raise Trouble('notSure')
            lines.append({'tex': r'\vec{a} \times \vec{b} = %s' % row(c), 'about': None})
            lines.append(line(r'\left|\vec{a} \times \vec{b}\right|', long(c)))
            steps.append(['vectorCross', r'\vec{a} \times \vec{b} = \left|\begin{array}{ccc}\vec{\imath} & \vec{\jmath} & \vec{k} \\ %s \\ %s\end{array}\right| = %s' % (' & '.join(tex(v) for v in a), ' & '.join(tex(v) for v in b), row(c))])
            notes.append(['crossArea', ''])
        elif n == 2:
            lines.append(line(r'S', tidy(Abs(a[0] * b[1] - a[1] * b[0]))) | {'name': 'parallelogramArea'})
    plot = None
    if n in (2, 3) and not a.free_symbols and (b is None or not b.free_symbols):
        plot = {'arrows': [[float(N(v)) for v in w] for w in (a, b) if w is not None]}
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': None, 'plot': plot}

TASKS.update({'reduce': reduce_task, 'determinant': determinant, 'inverse': inverse, 'combine': combine, 'eigen': eigen, 'system': system, 'vectors': vectors})
