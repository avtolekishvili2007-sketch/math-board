# Exact calculus for the board. It gets a problem as a tree (see js/expression.js), solves it with
# SymPy, checks the answer in a second way, and gives back TeX, numbers and formulas for pictures.
#
# Every answer is a dictionary:
#   lines: [{tex, about}]      what to show; about is a decimal value
#   notes: [[word, tex], ...]  remarks; the words are in js/words.js
#   steps: [[word, tex], ...]  how it was done, where that is known
#   checked: whether the second check agreed
import dataclasses, json, math, sys, time
import re as patterns
import mpmath
from sympy import *
from sympy.calculus.accumulationbounds import AccumulationBounds
from sympy.calculus.util import continuous_domain
from sympy.functions.elementary.trigonometric import TrigonometricFunction, InverseTrigonometricFunction
from sympy.functions.elementary.hyperbolic import HyperbolicFunction
from sympy.printing.latex import LatexPrinter
from sympy.integrals.manualintegrate import integral_steps
import sympy.integrals.manualintegrate as manual

class TooSlow(BaseException):
    """Stops one attempt that takes too long. SymPy does not catch it."""

def limited(seconds, run, other=None):
    """Runs something for a few seconds at most, and gives the other value when that was not enough."""
    end = time.monotonic() + seconds
    def watch(*_):
        if time.monotonic() > end:
            raise TooSlow('too slow')
    old = sys.gettrace()
    sys.settrace(watch)
    try:
        return run()
    except TooSlow:
        return other
    finally:
        sys.settrace(old)

class Trouble(Exception):
    """A problem that can be named in words: Trouble('noDerivative')."""

# ---------- from a tree to SymPy ----------
FUNCTIONS = {'sin': sin, 'cos': cos, 'tan': tan, 'cot': cot, 'sec': sec, 'csc': csc, 'asin': asin, 'acos': acos, 'atan': atan,
             'acot': lambda v: pi / 2 - atan(v), 'sinh': sinh, 'cosh': cosh, 'tanh': tanh, 'coth': coth, 'sqrt': sqrt, 'ln': log,
             'cbrt': lambda v: v ** Rational(1, 3), 'lg': lambda v: log(v) / log(10), 'exp': exp, 'abs': Abs, 'sign': sign, 'floor': floor, 'factorial': factorial}

# Letters with a meaning of their own, such as the whole number n of a sequence.
LETTERS = {}

def symbol(name, main):
    if name in LETTERS:
        return LETTERS[name]
    # Letters other than the variable stand for positive numbers.
    # With main='*' every letter is any real number, and there may be several variables: main=('x', 'y').
    return Symbol(name, real=True) if main == '*' or (name in main if isinstance(main, tuple) else name == main) else Symbol(name, positive=True)

def build(tree, main='x'):
    kind, rest = tree[0], tree[1:]
    if kind == 'n':
        return Rational(rest[0])
    if kind == 'v':
        return symbol(rest[0], main)
    if kind == 'c':
        return {'pi': pi, 'e': E, 'oo': oo}[rest[0]]
    if kind == 'f':
        return FUNCTIONS[rest[0]](build(rest[1], main))
    parts = [build(p, main) for p in rest]
    a, b = parts[0], parts[-1]
    if kind == '+':
        return a + b
    if kind == '-':
        return a - b
    if kind == '*':
        return a * b
    if kind == '/':
        if b == 0:
            raise Trouble('divideByZero')
        return a / b
    if kind == 'neg':
        return -a
    if kind == 'deg':
        return a * pi / 180
    if kind == '^':
        return a ** b
    if kind == 'root':
        return a ** (1 / b)
    if kind == 'log':
        return log(b) / log(a)
    raise Trouble('notClear')

# ---------- writing answers ----------
class Book(LatexPrinter):
    # In sequences 2⁻ⁿ is written as a fraction.
    def _print_Pow(self, expr):
        if LETTERS and expr.exp.free_symbols and expr.base != E and expr.exp.could_extract_minus_sign():
            return r'\frac{1}{%s}' % self._print(expr.base ** -expr.exp)
        return super()._print_Pow(expr)
    def _print_Mul(self, expr):
        low = [p for p in expr.args if p.is_Pow and p.exp.free_symbols and p.base != E and p.exp.could_extract_minus_sign()] if LETTERS else []
        if not low:
            return super()._print_Mul(expr)
        top, under = fraction(Mul(*[p for p in expr.args if p not in low]))
        minus = top.could_extract_minus_sign()
        return r'%s\frac{%s}{%s}' % ('- ' if minus else '', self._print(-top if minus else top), self._print(under * Mul(*[p.base ** -p.exp for p in low])))
    def _print_log(self, expr, exp=None):
        return r'\ln%s{\left(%s \right)}' % ('' if exp is None else '^{%s}' % exp, self._print(expr.args[0]))
    def _print_Piecewise(self, expr):
        rows = []
        for value, when in expr.args:
            rows.append(r'%s & %s' % (self._print(value), '' if when == True else self._print(when)))
        return r'\begin{cases} %s \end{cases}' % r' \\ '.join(rows)
    def _print_sign(self, expr, exp=None):
        text = r'\operatorname{sign}\left(%s\right)' % self._print(expr.args[0])
        return text if exp is None else r'\left(%s\right)^{%s}' % (text, exp)

BOOK = Book({'ln_notation': True, 'inv_trig_style': 'full', 'fold_short_frac': False, 'mul_symbol': None, 'root_notation': True})

# sin x and ln 3x need no brackets, unless something is multiplied after them.
SIMPLE = patterns.compile(r'(\\(?:sin|cos|tan|cot|sec|csc|ln|arcsin|arccos|arctan|sinh|cosh|tanh|coth)(?:\^\{-?\d+\})?)\{\\left\(((?:\d+ )?(?:\\pi )?(?:[a-zφ]|\d+|\\pi|\\sqrt\{[a-z0-9]\})|\\frac\{[^{}()+-]*\}\{[^{}()+-]*\}) \\right\)\}(?=$| [-+] |\}| \\right| \\(?:sin|cos|ln|tan|cot)| &|\\right|\))')
GREEK = {'α': r'\alpha', 'β': r'\beta', 'γ': r'\gamma', 'δ': r'\delta', 'ε': r'\varepsilon', 'θ': r'\theta', 'λ': r'\lambda', 'μ': r'\mu', 'φ': r'\varphi', 'ω': r'\omega'}
LN_BARS = patterns.compile(r'\\ln\{\\left\(\\left\|((?:(?!\\left\|).)*?)\\right\| \\right\)\}')

def tex(v):
    text = BOOK.doprint(v)
    text = patterns.sub(r'\\left\|\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}\\right\|', r'\\left|\1\\right|', text)
    text = LN_BARS.sub(r'\\ln\\left|\1\\right|', SIMPLE.sub(r'\1 \2', SIMPLE.sub(r'\1 \2', text)))
    if not any(c in GREEK for c in text):
        return text
    # ωx rather than xω.
    text = patterns.sub(r'(?<![a-z\\])([xt]) ([αβγδωμ])(?![\^_])', r'\2 \1', text)
    return patterns.sub(' +(?=[}^_]|$)', '', ''.join(GREEK[c] + ' ' if c in GREEK else c for c in text))

def typed(v):
    """The formula as one would type it, so that the board can draw it. None when it cannot."""
    try:
        return write(v)
    except Trouble:
        return None

NAMES = {sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc', asin: 'arcsin', acos: 'arccos', atan: 'arctan', sinh: 'sinh', cosh: 'cosh', tanh: 'tanh', coth: 'coth', log: 'ln', Abs: 'abs', sign: 'sign', floor: 'floor'}

def write(v, least=0):
    def wrap(text, level):
        return '(%s)' % text if level < least else text
    if v.is_Integer:
        return wrap(str(v), 1 if v < 0 else 4)
    if v.is_Rational:
        return wrap('%s/%s' % (v.p, v.q), 1)
    if v.is_Float:
        return wrap(('%.12f' % v).rstrip('0').rstrip('.'), 1 if v < 0 else 4)
    if v == pi:
        return 'π'
    if v == E:
        return 'e'
    if v.is_Symbol:
        return v.name
    if v.is_Add:
        out = ''
        # A polynomial is written from its highest power down.
        for part in v.as_ordered_terms():
            text = write(part, 1)
            out += text if not out else (' - ' + text[1:] if text.startswith('-') else ' + ' + text)
        return wrap(out, 1)
    if v.is_Mul:
        minus = v.could_extract_minus_sign()
        top, under = fraction(-v if minus else v)
        if under != 1:
            text = '%s/%s' % (write(top, 2), write(under, 3))
        else:
            c, others = top.as_coeff_Mul()
            text = '*'.join(([write(c, 2)] if c != 1 else []) + [write(p, 2) for p in Mul.make_args(others)])
        return wrap('-' + text if minus else text, 1 if minus or under != 1 else 2)
    if isinstance(v, exp):
        return wrap('e^(%s)' % write(v.args[0]), 3)
    if v.is_Pow:
        b, e = v.args
        if e == Rational(1, 2):
            return '√(%s)' % write(b)
        if e == Rational(1, 3):
            return '∛(%s)' % write(b)
        if e.is_negative:
            return wrap('1/%s' % write(b ** -e, 3), 1)
        return wrap('%s^%s' % (write(b, 4), write(e, 4)), 3)
    if v.func in NAMES:
        return '%s(%s)' % (NAMES[v.func], write(v.args[0]))
    raise Trouble('cannotDraw')

def about(v, digits=6):
    """A decimal value, or None when the exact value is already a short decimal or has letters."""
    if v is None or v.free_symbols or not v.is_finite and v.is_finite is not None or v.is_Integer:
        return None
    try:
        n = complex(N(v, 20))
    except Exception:
        return None
    if abs(n.imag) > 1e-12 * max(1, abs(n.real)) or not math.isfinite(n.real):
        return None
    return float('%.*g' % (digits, n.real))

def line(left, v):
    short = v.is_Rational and 10 ** 6 % v.q == 0
    return {'tex': '%s = %s' % (left, tex(v)), 'about': about(v), **({'equal': True} if short else {})}

def size(v):
    return count_ops(v) + len(str(v)) / 12

def neat(v):
    """The shortest of several ways to write the same thing."""
    # 1 + tg²x is written as 1/cos²x.
    v = v.subs({**{tan(t.args[0]) ** 2: 1 / cos(t.args[0]) ** 2 - 1 for t in v.atoms(tan)}, **{cot(t.args[0]) ** 2: 1 / sin(t.args[0]) ** 2 - 1 for t in v.atoms(cot)}}) if v.atoms(tan, cot) and not v.func in (tan, cot) else v
    # A short polynomial stays as it is.
    if v.is_Add and len(v.args) <= 5 and v.is_polynomial() and not any(p.has(Add) for p in v.args):
        return v
    if any(p.exp.free_symbols for p in v.atoms(Pow)):
        v = powsimp(v)
    # What stands under arctg and the like is tidied as well.
    v = v.replace(lambda e: isinstance(e, (atan, asin, log)) and e.args[0].is_Mul, lambda e: e.func(factor(e.args[0])))
    tries = [v]
    for make in (together, factor, simplify, trigsimp, lambda u: factor(simplify(u)), expand, lambda u: factor_terms(u)):
        try:
            tries.append(make(v))
        except Exception:
            pass
    best = min(tries, key=size)
    # A sum of simple terms stays a sum.
    return v if size(v) <= size(best) * 1.1 else best

# ---------- numbers, for the second check ----------
def numeric(f, x):
    g = lambdify(x, f, 'mpmath')
    def value(at):
        try:
            v = g(mpmath.mpf(at))
            v = mpmath.mpmathify(v)
        except Exception:
            return None
        if isinstance(v, mpmath.mpc):
            if abs(v.imag) > mpmath.mpf(10) ** (-mpmath.mp.dps * 0.6) * max(1, abs(v.real)):
                return None
            v = v.real
        return v if mpmath.isfinite(v) else None
    return value

def with_numbers(f, x):
    """Puts numbers in place of the other letters, for checking only."""
    others = sorted(f.free_symbols - {x}, key=str)
    values = [Rational(13, 10), Rational(17, 10), Rational(7, 10), Rational(23, 10), Rational(11, 10)]
    return {s: values[i % 5] + i // 5 for i, s in enumerate(others)}

def same_function(f, g, x):
    """Compares two functions at many places. True, False, or None when there is nowhere to compare."""
    put = with_numbers(f + g, x)
    f, g = numeric(f.subs(put), x), numeric(g.subs(put), x)
    seen = 0
    with mpmath.workdps(30):
        for at in [0.137, 0.71, 1.43, 2.19, 3.77, 6.1, 11.3, -0.23, -0.81, -1.57, -2.61, -4.3, -9.7]:
            a, b = f(at), g(at)
            if a is None:
                continue
            if b is None or abs(a - b) > mpmath.mpf(10) ** -12 * max(1, abs(a)):
                return False
            seen += 1
    return True if seen >= 2 else None

# ---------- derivatives ----------
def primed(v, x):
    """(v)' as a book writes it."""
    return r"\left(%s\right)'" % tex(v)

def derivative_steps(f, x, out, top=True):
    """Writes down each rule that is used, from the outside in."""
    d = neat(diff(f, x))
    if not f.has(x):
        if top:
            out.append(['ruleConstant', "%s = 0" % primed(f, x)])
        return
    if f == x:
        if top:
            out.append(['rulePower', "%s = 1" % primed(f, x)])
        return
    if f.is_Add:
        parts = f.as_ordered_terms()
        out.append(['ruleSum', "%s = %s" % (primed(f, x), '+'.join(primed(p, x) for p in parts))])
        for p in parts:
            derivative_steps(p, x, out, False)
        return
    c, rest = f.as_independent(x, as_Add=False)
    if c != 1 and f.is_Mul:
        # x²/3 and 5 sin x: the number stays in front.
        if rest == x:
            out.append(['ruleLinear', "%s = %s" % (primed(f, x), tex(c))])
            return
        out.append(['ruleFactor', r"%s = %s \cdot %s" % (primed(f, x), tex(c), primed(rest, x))])
        derivative_steps(rest, x, out, False)
        return
    top_, under = fraction(f)
    if under.has(x) and not (top_ == 1 and under.is_Pow and under.exp.is_Rational and under.base == x):
        if not top_.has(x):
            u = under
            out.append(['ruleChain', r"%s = -\frac{%s}{%s} \cdot %s" % (primed(f, x), tex(top_), tex(u ** 2), primed(u, x))])
            derivative_steps(u, x, out, False)
        else:
            out.append(['ruleQuotient', r"%s = \frac{%s \cdot %s - %s \cdot %s}{%s}" % (primed(f, x), primed(top_, x), bracket(under), bracket(top_), primed(under, x), tex(under ** 2))])
            derivative_steps(top_, x, out, False)
            derivative_steps(under, x, out, False)
        return
    if f.is_Mul:
        parts = list(f.as_ordered_factors())
        u, v = parts[0], Mul(*parts[1:])
        out.append(['ruleProduct', r"%s = %s \cdot %s + %s \cdot %s" % (primed(f, x), primed(u, x), bracket(v), bracket(u), primed(v, x))])
        derivative_steps(u, x, out, False)
        derivative_steps(v, x, out, False)
        return
    if f.is_Pow or isinstance(f, exp):
        b, e = f.as_base_exp()
        if b == x and not e.has(x):
            out.append(['rulePower', "%s = %s" % (primed(f, x), tex(d))])
            return
        if not b.has(x) and e == x:
            out.append(['ruleTable', "%s = %s" % (primed(f, x), tex(diff(f, x)))])
            return
        if b.has(x) and e.has(x):
            out.append(['ruleLogarithm', r"%s = %s \cdot %s" % (primed(f, x), tex(f), primed(e * log(b), x))])
            derivative_steps(e * log(b), x, out, False)
            return
        inner = e if e.has(x) else b
        outer = f * log(b) if e.has(x) else e * b ** (e - 1)
        out.append(['ruleChain', r"%s = %s \cdot %s" % (primed(f, x), tex(outer), primed(inner, x))])
        derivative_steps(inner, x, out, False)
        return
    if len(f.args) == 1:
        inner = f.args[0]
        if inner == x:
            out.append(['ruleTable', "%s = %s" % (primed(f, x), tex(diff(f, x)))])
            return
        t = Dummy('t', real=True)
        outer = diff(f.func(t), t).subs(t, inner)
        out.append(['ruleChain', r"%s = %s \cdot %s" % (primed(f, x), bracket(outer), primed(inner, x))])
        derivative_steps(inner, x, out, False)
        return
    raise Trouble('noSteps')

def bracket(v):
    return r'\left(%s\right)' % tex(v) if v.is_Add or v.could_extract_minus_sign() else tex(v)

def derivative(q):
    x = symbol(q['x'], q['x'])
    f, order = build(q['f'], q['x']), int(q.get('order') or 1)
    d, each = f, []
    for _ in range(order):
        d = neat(diff(d, x))
        each.append(d)
    if d.has(Derivative, Subs):
        raise Trouble('noDerivative')
    several = len(f.free_symbols) > 1
    name = {1: "f'", 2: "f''", 3: "f'''"}.get(order, 'f^{(%d)}' % order) + '(%s)' % tex(x)
    if several:
        name = (r'\frac{\partial f}{\partial %s}' if order == 1 else r'\frac{\partial^{%d} f}{\partial %s^{%d}}' % (order, '%s', order)) % tex(x)
    lines, notes, steps = [line(name, d)], [], []
    if order == 1:
        try:
            derivative_steps(f, x, steps)
            if len(steps) < 2 and steps and steps[0][0] in ('ruleConstant',):
                steps = []
            elif steps:
                steps.append(['ruleTogether', '%s = %s' % (name, tex(d))])
        except Exception:
            steps = []
    elif order > 1:
        steps = [['ruleTogether', '%s = %s' % ('f' + "'" * (i + 1) if i < 3 else 'f^{(%d)}' % (i + 1), tex(v))] for i, v in enumerate(each)]
    # The second check: a number worked out straight from the definition.
    checked = None
    if order <= 3:
        put = with_numbers(f, x)
        a, b = numeric(f.subs(put), x), numeric(d.subs(put), x)
        seen = 0
        with mpmath.workdps(40):
            for at in [0.137, 0.71, 1.43, 2.19, 3.77, -0.23, -0.81, -1.57, -2.61]:
                here = b(at)
                if a(at) is None or here is None or a(at - 1e-6) is None or a(at + 1e-6) is None:
                    continue
                try:
                    there = mpmath.diff(lambda t: a(t), at, order)
                except Exception:
                    continue
                if abs(there - here) > mpmath.mpf(10) ** -8 * max(1, abs(here)):
                    raise Trouble('notSure')
                seen += 1
        checked = seen >= 2 or None
    out = {'lines': lines, 'notes': notes, 'steps': steps, 'checked': checked, 'plot': {'f': typed(f), 'd': typed(d)} if not several else None}
    if q.get('at'):
        a = build(q['at'], q['x'])
        y, k = f.subs(x, a), d.subs(x, a)
        if order == 1:
            y, k = limit_value(f, x, a), limit_value(d, x, a)
        if k is None or not k.is_finite and k.is_finite is not None:
            notes.append(['noValueHere', '%s = %s' % (tex(x), tex(a))])
        else:
            k = neat(k)
            at = name.replace('(%s)' % tex(x), (r'\left(%s\right)' if 'frac' in tex(a) else '(%s)') % tex(a)) if not several else name + r'\bigg|_{%s=%s}' % (tex(x), tex(a))
            lines.append(line(at, k))
            if order == 1 and not several and y is not None:
                y = neat(y)
                tangent = expand(k * (x - a) + y)
                lines.append({'tex': r'y = %s' % tex(collect(tangent, x)), 'about': None, 'name': 'tangentLine'})
                out['plot'].update(at=float(N(a)), tangent=typed(tangent))
    return out

def limit_value(f, x, a):
    v = f.subs(x, a)
    if v is nan or v.has(zoo, oo, -oo, nan) or v.is_real is False:
        return None
    return v

# ---------- limits ----------
def odd_roots(f, x, near):
    """∛u is written as −∛(−u) where u is negative, because SymPy would use complex numbers there."""
    value = {}
    def change(p):
        b, e = p.args
        g = numeric(b, x)
        sample = [g(t) for t in near]
        if all(s is not None and s < 0 for s in sample):
            return (-1) ** e.p * (-b) ** e
        return p
    for p in sorted(f.atoms(Pow), key=count_ops):
        if p.exp.is_Rational and p.exp.q % 2 == 1 and p.exp.q > 1 and p.base.has(x):
            value[p] = change(p)
    return f.subs(value) if value else f

def one_side(f, x, a, way):
    """The limit from one side: ('value', v), ('none', bounds) or ('outside', None) where f does not exist."""
    put = with_numbers(f, x)
    if a in (oo, -oo):
        near = [mpmath.mpf(10) ** k * (1 if a == oo else -1) for k in (3, 5, 7)]
    else:
        c = mpmath.mpf(N(a.subs(put), 40))
        near = [c + way * mpmath.mpf(10) ** -k for k in (3, 5, 7)]
    f = odd_roots(f, x, near)
    g = numeric(f.subs(put), x)
    with mpmath.workdps(60):
        if all(g(t) is None for t in near):
            return 'outside', None
        far_x = Symbol('X', positive=True)
        v = limit(f, x, a, '+' if way > 0 else '-') if a not in (oo, -oo) else limit(f.subs(x, far_x if a == oo else -far_x), far_x, oo)
        if isinstance(v, AccumulationBounds) or v.has(AccumulationBounds):
            return 'none', v
        if isinstance(v, Limit) or v.has(Limit, nan) or v.has(I):
            raise Trouble('noExact')
        v = neat(v)
        # The second check: the values must go where the answer says.
        with mpmath.workdps(120):
            far = [6, 12, 24, 48]
            values = [g(mpmath.mpf(10) ** (k if a in (oo, -oo) else -k) * (way if a not in (oo, -oo) else (1 if a == oo else -1)) + (0 if a in (oo, -oo) else mpmath.mpf(N(a.subs(put), 120)))) for k in far]
        values = [t for t in values if t is not None]
        if len(values) >= 2:
            if v in (oo, -oo):
                if not all((t > 0) == (v == oo) for t in values[-2:]) or abs(values[-1]) < abs(values[0]) * 0.999:
                    raise Trouble('notSure')
            else:
                target = mpmath.mpf(N(v.subs(put), 40))
                gaps = [abs(t - target) for t in values]
                if gaps[-1] > gaps[0] * 1.001 + mpmath.mpf(10) ** -15 or gaps[-1] > 0.2 * max(1, abs(target)):
                    raise Trouble('notSure')
    return 'value', v

def limit_task(q):
    x = symbol(q['x'], q['x'])
    f, a, side = build(q['f'], q['x']), build(q['to'], q['x']), q.get('side') or 'both'
    if a.has(x):
        raise Trouble('notClear')
    far = a in (oo, -oo)
    head = lambda s='': r'\lim_{%s \to %s%s} %s' % (tex(x), tex(a), s, bracket(f))
    notes, plot = [], {'f': typed(f), 'to': None if far else float(N(a)) if not a.free_symbols else None, 'far': 1 if a == oo else -1 if a == -oo else 0, 'value': None}
    def tell(kind, v, s=''):
        if kind == 'value':
            if v.is_finite and not v.free_symbols:
                plot['value'] = float(N(v))
            return line(head(s), v)
        if kind == 'none':
            low, high = (v.min, v.max) if isinstance(v, AccumulationBounds) else (None, None)
            notes.append(['keepsMoving', r'%s \ldots %s' % (tex(low), tex(high))] if low is not None and low.is_finite and high.is_finite else ['noLimit', ''])
            return {'tex': head(s) + r'\;\;\nexists', 'about': None}
        raise Trouble('notDefinedNear')
    if far or side != 'both':
        way = 1 if side != 'left' else -1
        kind, v = one_side(f, x, a, way)
        lines = [tell(kind, v, '' if far else '^{+}' if way > 0 else '^{-}')]
    else:
        left, right = one_side(f, x, a, -1), one_side(f, x, a, 1)
        if left[0] == 'outside' and right[0] == 'outside':
            raise Trouble('notDefinedNear')
        if left[0] == 'outside' or right[0] == 'outside':
            way = 1 if left[0] == 'outside' else -1
            lines = [tell(*(right if way > 0 else left), '^{+}' if way > 0 else '^{-}')]
            notes.append(['onlyRight' if way > 0 else 'onlyLeft', ''])
        elif left[0] == right[0] == 'value' and (left[1] == right[1] or simplify(left[1] - right[1]) == 0):
            lines = [tell(*right)]
        elif left[0] == right[0] == 'none':
            lines = [tell(*right)]
        else:
            lines = [tell(*left, '^{-}'), tell(*right, '^{+}'), {'tex': head() + r'\;\;\nexists', 'about': None}]
            notes.append(['sidesDiffer', ''])
            plot['value'] = None
    value = f.subs(x, a) if not far else None
    if value is not None and not notes and value.is_finite and value.is_real and not value.has(nan) and lines[0]['tex'].endswith(tex(value)):
        notes.append(['justPut', '%s = %s' % (tex(x), tex(a))])
    return {'lines': lines, 'notes': notes, 'steps': [], 'checked': True, 'plot': plot if len(f.free_symbols) <= 1 else None}

# ---------- integrals ----------
SPECIAL = (erf, erfi, erfc, Si, Ci, Shi, Chi, li, Li, Ei, expint, fresnels, fresnelc, gamma, lowergamma, uppergamma, polylog, elliptic_f, elliptic_e, elliptic_k, hyper, meijerg, zeta, LambertW)

OWN = set()

def bars(F, x):
    """ln u becomes ln|u| where u can be negative. A logarithm that was in the problem stays."""
    def change(e):
        u = e.args[0]
        if not u.has(x) or u.is_positive or e in OWN:
            return e
        if u.func in (Abs, exp):
            return e
        g = numeric(u.subs(with_numbers(u, x)), x)
        values = [g(t) for t in [-50, -9.7, -4.3, -2.61, -1.57, -0.81, -0.23, -0.01, 0.01, 0.137, 0.71, 1.43, 2.19, 3.77, 6.1, 50]]
        return log(Abs(u)) if any(v is not None and v < 0 for v in values) else e
    return F.replace(lambda e: isinstance(e, log), change)

def slope(F, x):
    """The derivative, where (ln|u|)' = u'/u and |u|' = u'·sign u."""
    logs = {e: Dummy() for e in F.atoms(log) if isinstance(e.args[0], Abs)}
    d = F.subs(logs)
    # A floor and a sign do not change except where they jump.
    steps = {e: Dummy() for e in d.atoms(floor, sign)}
    d = d.subs(steps)
    whole = diff(d, x) + Add(*[diff(d, v) * slope(e.args[0].args[0], x) / e.args[0].args[0] for e, v in logs.items() if d.has(v)])
    return whole.subs({v: k for k, v in steps.items()}).subs({v: k for k, v in logs.items()})

def general(rule):
    """Where a rule has a special case for some value of a letter, the general case is taken."""
    if isinstance(rule, manual.PiecewiseRule):
        return general(rule.subfunctions[0][0])
    if not dataclasses.is_dataclass(rule):
        return rule
    change = {}
    for field in dataclasses.fields(rule):
        v = getattr(rule, field.name)
        if isinstance(v, manual.Rule):
            change[field.name] = general(v)
        elif isinstance(v, list) and v and isinstance(v[0], manual.Rule):
            change[field.name] = [general(k) for k in v]
    return dataclasses.replace(rule, **change) if change else rule

def manual_answer(f, x):
    """An answer found by school rules: (antiderivative, rule, first steps)."""
    try:
        rule = general(integral_steps(f, x))
        if rule.contains_dont_know():
            return None, None
        return rule.eval(), rule
    except Exception:
        return None, None

def with_bars(f, x):
    """|u| with a straight u: the integral is worked out for each sign and joined where u = 0."""
    found = list(f.atoms(Abs))
    if len(found) != 1 or not found[0].args[0].is_polynomial(x) or degree(found[0].args[0], x) != 1:
        return None
    u, s = found[0].args[0], Symbol('sigma', positive=True)
    root = solve(u, x)[0]
    F = integrate(f.subs(found[0], s * u), x)
    if F.has(Integral, Piecewise):
        return None
    G = factor(rem(expand(F - F.subs(x, root)), s ** 2 - 1, s))
    if G.has(nan, zoo, oo) or degree(expand(G), s) != 1:
        return None
    return factor(cancel(G / (s * u))) * Abs(u) if not cancel(G / (s * u)).has(s) else None

def find_antiderivative(f, x):
    OWN.clear()
    OWN.update(f.atoms(log))
    good = lambda G: G is not None and not G.has(Integral, Piecewise, nan, zoo, I) and same_function(f, slope(G, x), x) is not False
    tries = []
    if f.has(Abs):
        G = with_bars(f, x)
        if good(G):
            return G, None
    F, rule = manual_answer(f, x)
    if good(F):
        tries.append((F, rule))
    # A fraction is first split into simple ones.
    if f.is_rational_function(x):
        g = apart(f, x)
        if g != f and g.is_Add:
            G, split = manual_answer(g, x)
            if good(G) and (not tries or size(G) < size(F) + 6):
                tries = [(G, manual.RewriteRule(f, x, g, split))]
    if tries and size(tries[0][0]) < 14:
        return tries[0]
    G = integrate(f, x)
    if isinstance(G, Piecewise):
        G = G.args[-1][0] if not G.args[-1][0].has(Integral) else G.args[0][0]
    if G.has(I):
        G = simplify(G.rewrite(cos))
    if G.has(floor):
        # Only a number that jumps: it belongs to C on each piece.
        G = G.replace(lambda e: isinstance(e, floor), lambda e: Integer(0))
    if good(G):
        tries.append((G, None))
    if not tries:
        return None, None
    if tries[0][1] and len(tries) == 2 and size(tries[0][0]) < size(tries[1][0]) * 1.6 + 4:
        return tries[0]
    return min(tries, key=lambda t: size(t[0]))

def tidy_antiderivative(F, x):
    # arsh x and the like are written with logarithms.
    F = F.replace(asinh, lambda u: log(u + sqrt(u ** 2 + 1))).replace(acosh, lambda u: log(u + sqrt(u ** 2 - 1))).replace(atanh, lambda u: log((1 + u) / (1 - u)) / 2)
    # A number that stands alone belongs to C.
    options = []
    for G in (F, neat(F), expand(F), factor_terms(F)):
        G = Add(*[p for p in Add.make_args(G) if p.has(x)])
        options.append(bars(G, x))
    return min(options, key=size)

def integral_name(f, x, low=None, high=None):
    ends = '' if low is None else r'_{%s}^{%s}' % (tex(low), tex(high))
    return r'\int%s %s\,d%s' % (r'\limits' + ends if ends else '', bracket(f) if f != 1 else '', tex(x))

def number_in_front(c):
    return '-' if c == -1 else '' if c == 1 else tex(c)

def antiderivative(q):
    x = symbol(q['x'], q['x'])
    f = build(q['f'], q['x'])
    F, rule = find_antiderivative(f, x)
    if F is None:
        raise Trouble('noIntegral')
    F = tidy_antiderivative(F, x)
    ok = same_function(f, slope(F, x), x)
    if ok is False:
        raise Trouble('notSure')
    notes, steps = [], []
    if F.has(*SPECIAL):
        notes.append(['specialFunction', ', '.join(sorted({tex(e) for e in F.atoms(*SPECIAL)}, key=len)[:2])])
    if rule is not None:
        try:
            integral_story(rule, steps)
            steps.append(['ruleTogether', '%s = %s + C' % (integral_name(f, x), tex(F))])
            if len(steps) < 2:
                steps = []
        except Exception:
            steps = []
    if len(f.free_symbols - {x}):
        notes.append(['lettersPositive', ''])
    return {'lines': [{'tex': '%s = %s + C' % (integral_name(f, x), tex(F)), 'about': None}], 'notes': notes, 'steps': steps, 'checked': ok, 'plot': {'f': typed(f), 'F': typed(F)} if len(f.free_symbols) <= 1 else None}

TABLE = ('ConstantRule', 'PowerRule', 'ExpRule', 'ReciprocalRule', 'SinRule', 'CosRule', 'SecTanRule', 'CscCotRule', 'Sec2Rule', 'Csc2Rule', 'SinhRule', 'CoshRule', 'ArctanRule', 'ArcsinRule', 'ArcsinhRule', 'ReciprocalSqrtQuadraticRule', 'ErfRule', 'SiRule', 'CiRule', 'EiRule', 'LiRule', 'FresnelSRule', 'FresnelCRule', 'NestedPowRule', 'SqrtQuadraticRule')

def integral_story(rule, out):
    kind, f, x = type(rule).__name__, rule.integrand, rule.variable
    name = integral_name(f, x)
    if len(out) > 24:
        raise Trouble('noSteps')
    if kind in TABLE:
        out.append(['ruleTable', '%s = %s' % (name, tex(bars(rule.eval(), x)))])
    elif kind == 'ConstantTimesRule':
        out.append(['ruleFactor', r'%s = %s %s' % (name, number_in_front(rule.constant), integral_name(rule.other, x))])
        integral_story(rule.substep, out)
    elif kind == 'AddRule':
        out.append(['ruleSumInt', '%s = %s' % (name, ' + '.join(integral_name(s.integrand, x) for s in rule.substeps))])
        for s in rule.substeps:
            integral_story(s, out)
    elif kind == 'URule':
        u = rule.u_var
        nice = {u: Symbol('u' if str(x) != 'u' else 'w', real=True)}
        inner, by = rule.substep.integrand, neat(diff(rule.u_func, x))
        if f.has(u):
            f = simplify(inner.subs(u, rule.u_func) * by)
            name = integral_name(f, x)
        out.append(['ruleSubstitute', r'%s = %s,\quad d%s = %s\,d%s' % (tex(nice[u]), tex(rule.u_func), tex(nice[u]), '' if by == 1 else bracket(by), tex(x))])
        out.append(['becomes', '%s = %s' % (name, integral_name(inner, u).replace(tex(u), tex(nice[u])))])
        before = len(out)
        integral_story(rule.substep, out)
        for s in out[before:]:
            s[1] = s[1].replace(tex(u), tex(nice[u]))
        out.append(['putBack', '= %s' % tex(bars(rule.eval(), x))])
    elif kind == 'PartsRule':
        u, dv, v = rule.u, rule.dv, rule.v_step.eval()
        out.append(['ruleParts', r'u = %s,\quad dv = %s\,d%s\quad\Rightarrow\quad du = %s\,d%s,\quad v = %s' % (tex(u), tex(dv), tex(x), '' if neat(diff(u, x)) == 1 else bracket(neat(diff(u, x))), tex(x), tex(bars(v, x)))])
        if rule.second_step is not None:
            rest = v * diff(u, x)
            out.append(['becomes', '%s = %s - %s' % (name, tex(u * v), integral_name(neat(rest), x))])
            integral_story(rule.second_step, out)
    elif kind == 'CyclicPartsRule':
        total, sign_ = Integer(0), 1
        for part in rule.parts_rules:
            u, dv, v = part.u, part.dv, part.v_step.eval()
            out.append(['ruleParts', r'u = %s,\quad dv = %s\,d%s\quad\Rightarrow\quad du = %s\,d%s,\quad v = %s' % (tex(u), tex(dv), tex(x), bracket(neat(diff(u, x))), tex(x), tex(v))])
            total += sign_ * u * v
            sign_ = -sign_
        c = rule.coefficient
        out.append(['ruleCyclic', '%s = %s %s %s %s' % (name, tex(total), '-' if c.could_extract_minus_sign() else '+', '' if abs(c) == 1 else tex(abs(c)), name)])
    elif kind == 'RewriteRule' or kind == 'CompleteSquareRule':
        out.append(['ruleRewrite', '%s = %s' % (tex(f), tex(rule.rewritten))])
        integral_story(rule.substep, out)
    elif kind == 'AlternativeRule':
        # Several ways work: the shortest story is told.
        stories = []
        for s in rule.alternatives:
            try:
                mine = []
                integral_story(s, mine)
                stories.append(mine)
            except Trouble:
                pass
        if not stories:
            raise Trouble('noSteps')
        out.extend(min(stories, key=lambda s: sum(len(t) for _, t in s)))
    else:
        raise Trouble('noSteps')

def roots_between(u, x, low, high):
    try:
        roots = solveset(u, x, Interval(low, high))
        if isinstance(roots, FiniteSet):
            return list(roots)
        if roots is not S.EmptySet and low.is_finite and high.is_finite:
            roots = list(roots)
            return roots if len(roots) < 200 else []
    except Exception:
        pass
    return []

def breaks(f, x, low, high):
    """Places between the ends where f has no value or runs off to infinity."""
    found = set()
    for part in [under for under in [fraction(together(f))[1]] if under.has(x)] + [1 / l.args[0] for l in f.atoms(log) if l.args[0].has(x)] + [cos(t.args[0]) for t in f.atoms(tan, sec) if t.args[0].has(x)] + [sin(t.args[0]) for t in f.atoms(cot, csc) if t.args[0].has(x)] + [p.base for p in f.atoms(Pow) if p.exp.is_negative and p.base.has(x)]:
        top = fraction(part)[0] if not part.is_Pow else part.base
        top = part if part.has(x) and not (part.is_Pow and part.exp.is_negative) else part.base
        found.update(roots_between(top, x, low, high))
    return sorted([r for r in found if r.is_real and low <= r <= high], key=lambda r: float(N(r)))

def number_integral(f, x, points):
    g = numeric(f, x)
    def h(t):
        v = g(t)
        return v if v is not None else mpmath.mpf(0)
    with mpmath.workdps(25):
        ends = [mpmath.inf if p == oo else -mpmath.inf if p == -oo else mpmath.mpf(N(p, 30)) for p in points]
        v, error = mpmath.quad(h, ends, error=True, maxdegree=8)
        return v, error

def definite(f, x, low, high):
    """The exact value between two ends, checked by adding up numbers. Gives (value, number, notes, F)."""
    notes = []
    if low.free_symbols or high.free_symbols or f.free_symbols - {x}:
        F, rule = find_antiderivative(f, x)
        if F is None:
            raise Trouble('noIntegral')
        notes.append(['lettersPositive', ''])
        v = limit(F, x, high, '-') - limit(F, x, low, '+')
        if v.has(nan, zoo, Limit):
            raise Trouble('noExact')
        return neat(v), None, notes, F
    turned = low > high
    if turned:
        low, high = high, low
    sign_ = -1 if turned else 1
    if low == high:
        return Integer(0), mpmath.mpf(0), notes, None
    # f must have values all the way.
    g = numeric(f, x)
    a, b = [max(-60.0, min(60.0, float(N(p)))) if p in (oo, -oo) else float(N(p)) for p in (low, high)]
    inside = [a + (b - a) * (i + 0.5137) / 60 for i in range(60)]
    lost = sum(g(t) is None for t in inside)
    if lost > 1:
        raise Trouble('notDefinedInside')
    cuts = breaks(f, x, low, high)
    improper = low == -oo or high == oo or any(g(N(c, 30)) is None or abs(g(N(c, 30))) > 1e12 for c in cuts)
    F, rule = find_antiderivative(f, x)
    # The antiderivative may jump where the function itself does not.
    jumps = set(cuts) | (set(breaks(F, x, low, high)) if F is not None else set())
    ends = [low] + sorted([c for c in jumps if low < c < high], key=lambda c: float(N(c))) + [high]
    total = Integer(0)
    parts_known = F is not None
    if F is not None:
        G = bars(F, x)
        for p, q in zip(ends, ends[1:]):
            # An antiderivative can jump, so it is followed piece by piece.
            try:
                v = limit(G, x, q, '-') - limit(G, x, p, '+')
            except Exception:
                parts_known = False
                break
            if v.has(AccumulationBounds) and improper:
                notes.append(['diverges', ''])
                return None, None, notes, F
            if v.has(AccumulationBounds) or v is nan or v.has(nan, Limit):
                parts_known = False
                break
            if v.has(oo, -oo, zoo):
                if not improper:
                    parts_known = False
                    break
                notes.append(['diverges', ''])
                return (v * sign_ if len(ends) == 2 else None), None, notes, F
            total += v
    try:
        # A corner, as |x| has at 0, is an end for the adding up too.
        corners = [c for u in f.atoms(Abs, sign) for c in roots_between(u.args[0], x, low, high)]
        number, error = number_integral(f, x, sorted({*ends, *corners}, key=lambda c: float(N(c)) if c not in (oo, -oo) else (math.inf if c == oo else -math.inf)))
    except Exception:
        number, error = None, mpmath.inf
    close = lambda v: v is not None and not v.has(AccumulationBounds, Integral, nan, zoo) and v.is_finite is not False and not v.has(I) and number is not None and abs(mpmath.mpf(N(v, 25)) - number) < max(mpmath.mpf(10) ** -6, 50 * abs(error)) * max(1, abs(number))
    if parts_known and not close(total):
        parts_known = False
    if not parts_known:
        try:
            total = integrate(f, (x, low, high))
        except Exception:
            total = nan
        if total in (oo, -oo):
            notes.append(['diverges', ''])
            return total * sign_, None, notes, F
        parts_known = close(total)
    if improper:
        notes.append(['improper', ''])
    if parts_known and total.has(*SPECIAL):
        notes.append(['specialFunction', ''])
    if parts_known:
        return neat(total) * sign_, number * sign_ if number is not None else None, notes, F
    if number is None or error > 1e-6 * max(1, abs(number)):
        raise Trouble('noIntegral')
    notes.append(['onlyNumber', ''])
    return None, number * sign_, notes, F

def integral(q):
    if not q.get('from') and not q.get('to'):
        return antiderivative(q)
    if not q.get('from') or not q.get('to'):
        raise Trouble('bothEnds')
    x = symbol(q['x'], q['x'])
    f, low, high = build(q['f'], q['x']), build(q['from'], q['x']), build(q['to'], q['x'])
    if low.has(x) or high.has(x):
        raise Trouble('notClear')
    v, number, notes, F = definite(f, x, low, high)
    name = integral_name(f, x, low, high)
    steps = []
    if v is not None:
        lines = [line(name, v)]
        if F is not None and v.is_finite and not F.has(Piecewise) and low.is_finite is not False and high.is_finite is not False and not any(n[0] == 'improper' for n in notes):
            G = tidy_antiderivative(F, x)
            steps = [['findF', '%s = %s + C' % (integral_name(f, x), tex(G))], ['newton', r'%s = \left. %s \right|_{%s}^{%s} = %s' % (name, bracket(G), tex(low), tex(high), tex(v))]]
    elif number is not None:
        lines = [{'tex': r'%s \approx %s' % (name, '%.8g' % number), 'about': None}]
    else:
        lines = [{'tex': name, 'about': None}]
    finite = low.is_finite and high.is_finite and not (f.free_symbols - {x} or low.free_symbols or high.free_symbols)
    plot = {'f': typed(f), 'from': float(N(low)), 'to': float(N(high)), 'value': float(number) if number is not None else None} if finite else None
    if plot is None and not (f.free_symbols - {x} or low.free_symbols or high.free_symbols):
        plot = {'f': typed(f), 'from': None if low == -oo else float(N(low)), 'to': None if high == oo else float(N(high)), 'value': None}
    return {'lines': lines, 'notes': notes, 'steps': steps, 'checked': number is not None or None, 'plot': plot}

def volume(q):
    x = symbol(q['x'], q['x'])
    f, low, high, axis = build(q['f'], q['x']), build(q['from'], q['x']), build(q['to'], q['x']), q.get('axis') or 'x'
    if f.free_symbols - {x} or not low.is_finite or not high.is_finite or low.free_symbols or high.free_symbols:
        raise Trouble('plainEnds')
    if low > high:
        low, high = high, low
    if axis == 'x':
        inner, front, shown = f ** 2, pi, r'V = \pi\int\limits_{%s}^{%s} %s\,d%s' % (tex(low), tex(high), r'\left(%s\right)^{2}' % tex(f), tex(x))
    else:
        if low < 0:
            raise Trouble('needPositive')
        g = numeric(f, x)
        if any((g(float(low) + float(high - low) * (i + 0.5) / 50) or 0) < -1e-12 for i in range(50)):
            raise Trouble('needAbove')
        inner, front, shown = x * f, 2 * pi, r'V = 2\pi\int\limits_{%s}^{%s} %s \cdot %s\,d%s' % (tex(low), tex(high), tex(x), bracket(f), tex(x))
    v, number, notes, F = definite(expand(inner) if size(expand(inner)) < 3 * size(inner) else inner, x, low, high)
    if v is not None:
        lines = [line(shown, neat(front * v))]
    elif number is not None:
        lines = [{'tex': r'%s \approx %s' % (shown, '%.8g' % (number * mpmath.pi * (1 if axis == 'x' else 2))), 'about': None}]
    else:
        lines = [{'tex': shown, 'about': None}]
    return {'lines': lines, 'notes': notes, 'steps': [], 'checked': number is not None or None, 'plot': {'f': typed(f), 'from': float(N(low)), 'to': float(N(high)), 'axis': axis}}

# ---------- Taylor ----------
def taylor(q):
    x = symbol(q['x'], q['x'])
    f, a, n = build(q['f'], q['x']), build(q['at'], q['x']) if q.get('at') else Integer(0), int(q.get('order') or 5)
    if a.has(x) or not a.is_finite:
        raise Trouble('notClear')
    # The derivatives at a, one after another.
    t, terms, d = Symbol('t', real=True), [], f
    try:
        made = series(f.subs(x, a + t), t, 0, n + 1).removeO()
        poly = Poly(expand(made), t)
        terms = [neat(poly.coeff_monomial(t ** k)) for k in range(n + 1)]
        if any(c.has(t, I, oo, zoo, nan) for c in terms):
            raise Trouble('noTaylor')
    except Trouble:
        raise
    except Exception:
        raise Trouble('noTaylor')
    # The second check: close to a the difference must be tiny.
    g = numeric(f.subs(with_numbers(f, x)), x)
    put = with_numbers(f, x)
    with mpmath.workdps(80):
        c = mpmath.mpf(N(a.subs(put), 80))
        h = mpmath.mpf(10) ** -4
        values = [mpmath.mpf(N(v.subs(put), 80)) for v in terms]
        for s in (1, -1):
            real = g(c + s * h)
            if real is None:
                raise Trouble('noTaylor')
            if abs(real - sum(v * (s * h) ** k for k, v in enumerate(values))) > mpmath.mpf(10) ** (-4 * (n + 1) + 8):
                raise Trouble('noTaylor')
    step = tex(x) if a == 0 else r'\left(%s\right)' % tex(x - a)
    out, texts = '', []
    for k, c in enumerate(terms):
        if c == 0:
            continue
        power = '' if k == 0 else step if k == 1 else '%s^{%d}' % (step, k)
        minus = c.could_extract_minus_sign()
        v = -c if minus else c
        top, under = fraction(v)
        if k == 0:
            body = tex(v)
        elif under != 1:
            body = r'\frac{%s}{%s}' % (power if top == 1 else (bracket(top) + power), tex(under))
        else:
            body = power if v == 1 else (r'\left(%s\right)' % tex(v) if v.is_Add else tex(v)) + ' ' + power
        out += (' - ' if minus else ' + ' if out else '') + body
    rest = r'o\left(%s\right)' % ('%s^{%d}' % (step, n) if n > 1 else step if n == 1 else '1')
    result = {'lines': [{'tex': r'%s = %s + %s' % (tex(f), out or '0', rest), 'about': None}], 'notes': [], 'checked': True, 'plot': None}
    result['steps'] = [['coefficient', r"\frac{f^{(%d)}(%s)}{%d!} = %s" % (k, tex(a), k, tex(c))] for k, c in enumerate(terms)] if n <= 12 else []
    if not f.free_symbols - {x} and not a.free_symbols:
        # Decimal coefficients keep the drawn formula short.
        near = 'x' if a == 0 else '(x - %s)' % write(a, 4) if not a.could_extract_minus_sign() else '(x + %s)' % write(-a, 4)
        parts = []
        for k, c in enumerate(terms):
            if c != 0:
                minus = c.could_extract_minus_sign()
                v = -c if minus else c
                v = v if len(str(v)) < 14 else Float(N(v, 12))
                body = write(v, 2) if k == 0 else ('' if v == 1 else write(v, 3) + '*') + near + ('' if k == 1 else '^%d' % k)
                parts.append((k, ('-' if minus else '+') + body))
            texts.append((''.join(p for _, p in parts)).lstrip('+') or '0')
        result['plot'] = {'f': typed(f), 'at': float(N(a)), 'sums': texts}
    return result

TASKS = {'limit': limit_task, 'derivative': derivative, 'integral': integral, 'volume': volume, 'taylor': taylor}

def answer(raw):
    q = json.loads(raw)
    mpmath.mp.dps = 15
    LETTERS.clear()
    try:
        out = TASKS[q['task']](q)
    except Trouble as e:
        out = {'trouble': str(e)}
    except (NotImplementedError, ValueError, TypeError, ZeroDivisionError, OverflowError, RecursionError, AttributeError, IndexError, KeyError, ArithmeticError, AssertionError, TooSlow) as e:
        out = {'trouble': 'noExact', 'why': '%s: %s' % (type(e).__name__, str(e)[:200])}
    return json.dumps(out)
