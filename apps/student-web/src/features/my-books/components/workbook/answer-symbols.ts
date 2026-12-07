// The "Symbols" panel of the written answer box (Figma 16.2: Symbols panel · Maths / Physics / Chemistry / Biology /
// Social Science). `char` is what goes into the answer; `label` is what the cell shows when that differs (x², X⁺, …);
// `name` is what the search matches ("theta", "arrow").

export interface AnswerSymbol {
  char: string;
  name: string;
  label?: string;
}

export const SYMBOL_SUBJECTS = ['Maths', 'Physics', 'Chemistry', 'Biology', 'Social Science'] as const;
export type SymbolSubject = (typeof SYMBOL_SUBJECTS)[number];

const s = (char: string, name: string, label?: string): AnswerSymbol => ({ char, name, label });

export const ANSWER_SYMBOLS: Record<SymbolSubject, AnswerSymbol[]> = {
  Maths: [
    s('±', 'plus minus'),
    s('×', 'multiply times'),
    s('÷', 'divide'),
    s('≠', 'not equal'),
    s('≈', 'approximately equal'),
    s('≤', 'less than or equal'),
    s('≥', 'greater than or equal'),
    s('√', 'square root'),
    s('∛', 'cube root'),
    s('∞', 'infinity'),
    s('π', 'pi'),
    s('∑', 'sum sigma'),
    s('∫', 'integral'),
    s('∂', 'partial derivative'),
    s('°', 'degree'),
    s('∠', 'angle'),
    s('⊥', 'perpendicular'),
    s('∥', 'parallel'),
    s('△', 'triangle'),
    s('∈', 'element of belongs'),
    s('∉', 'not element of'),
    s('⊂', 'subset'),
    s('∪', 'union'),
    s('∩', 'intersection'),
    s('∅', 'empty set'),
    s('⇒', 'implies arrow'),
    s('⇔', 'if and only if arrow'),
    s('∴', 'therefore'),
    s('∵', 'because since'),
    s('½', 'half fraction'),
    s('⅓', 'third fraction'),
    s('¼', 'quarter fraction'),
    s('²', 'squared power two', 'x²'),
    s('³', 'cubed power three', 'x³'),
    s('ⁿ', 'power n', 'xⁿ'),
    s('′', 'prime'),
  ],
  Physics: [
    s('Ω', 'omega ohm'),
    s('μ', 'mu micro'),
    s('λ', 'lambda wavelength'),
    s('θ', 'theta angle'),
    s('ω', 'omega angular velocity'),
    s('α', 'alpha'),
    s('β', 'beta'),
    s('γ', 'gamma'),
    s('ρ', 'rho density'),
    s('σ', 'sigma'),
    s('τ', 'tau torque'),
    s('φ', 'phi'),
    s('ε', 'epsilon'),
    s('η', 'eta efficiency'),
    s('ν', 'nu frequency'),
    s('Φ', 'phi flux'),
    s('Δ', 'delta change'),
    s('ħ', 'h bar planck'),
    s('Å', 'angstrom'),
    s('℃', 'degree celsius'),
    s('∝', 'proportional to'),
    s('⁻¹', 'inverse power minus one', 'x⁻¹'),
    s('⁻²', 'power minus two', 'x⁻²'),
    s('·', 'dot multiply'),
  ],
  Chemistry: [
    s('→', 'arrow right yields'),
    s('⇌', 'equilibrium arrow'),
    s('⇄', 'reversible arrow'),
    s('↑', 'arrow up gas'),
    s('↓', 'arrow down precipitate'),
    s('≡', 'triple bond identical'),
    s('⁺', 'plus charge positive ion', 'X⁺'),
    s('⁻', 'minus charge negative ion', 'X⁻'),
    s('²⁺', 'two plus charge', 'X²⁺'),
    s('²⁻', 'two minus charge', 'X²⁻'),
    s('³⁺', 'three plus charge', 'X³⁺'),
    s('³⁻', 'three minus charge', 'X³⁻'),
    s('₁', 'subscript one', 'X₁'),
    s('₂', 'subscript two', 'X₂'),
    s('₃', 'subscript three', 'X₃'),
    s('₄', 'subscript four', 'X₄'),
    s('⊖', 'standard state'),
    s('‡', 'transition state double dagger'),
  ],
  Biology: [
    s('♂', 'male'),
    s('♀', 'female'),
    s('⚥', 'hermaphrodite bisexual'),
    s('⊕', 'actinomorphic circled plus'),
    s('Ḡ', 'g bar'),
    s('G̲', 'g underline'),
  ],
  'Social Science': [
    s('₹', 'rupee currency'),
    s('$', 'dollar currency'),
    s('€', 'euro currency'),
    s('£', 'pound currency'),
    s('¥', 'yen currency'),
    s('″', 'seconds double prime'),
    s('‰', 'per mille'),
    s('№', 'number'),
  ],
};

/** Symbols whose name, character or label matches the search, across all subjects. */
export function searchSymbols(query: string): AnswerSymbol[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const seen = new Set<string>();
  return Object.values(ANSWER_SYMBOLS)
    .flat()
    .filter((symbol) => symbol.name.includes(q) || symbol.char === q || symbol.label?.toLowerCase() === q)
    .filter((symbol) => (seen.has(symbol.char) ? false : (seen.add(symbol.char), true)));
}

/**
 * The Solve with AI chat's "fx" panel (Figma M · 07.2 Symbols Maths / Physics / Chemistry): what each cell shows and
 * adds to the question; `insert` when the text added differs (x² adds ²).
 */
export const SOCRATES_SYMBOL_SUBJECTS = ['Maths', 'Physics', 'Chemistry'] as const;
export type SocratesSymbolSubject = (typeof SOCRATES_SYMBOL_SUBJECTS)[number];

const cells = (list: string) => list.split(' ').map((label) => ({ label, insert: label }));
const power = (label: string, insert: string) => ({ label, insert });

export const SOCRATES_SYMBOLS: Record<SocratesSymbolSubject, { label: string; insert: string }[]> = {
  Maths: [
    ...cells('sin cos tan cot sec cosec sin⁻¹ cos⁻¹ tan⁻¹ log ln eˣ ∫ ∫ₐᵇ d/dx dy/dx lim |x| n! ⁿCᵣ ⁿPᵣ θ π √ ∛ ∑ ∏ ∞'),
    power('x²', '²'),
    power('x³', '³'),
    power('xⁿ', 'ⁿ'),
    ...cells('± × ÷ ≠ ≈ ≤ ≥ ∝ ° ∠ ⊥ ∥ △ ∈ ∉ ⊂ ⊆ ∪ ∩ ∅ ℝ ℕ ℤ ∴ ∵ → ⇒ ⇔ α β γ φ Δ ∂ a⃗ â'),
  ],
  Physics: cells(
    'λ μ ν ω Ω ρ σ τ φ θ α β γ ε η π Δ ħ ε₀ μ₀ v⃗ F⃗ î ĵ k̂ ⊙ ⊗ ∫ ∮ ∂ ∇ √ ∑ ∝ ≈ ∞ ± × ° ℃ Å → ⇒ ² ³ ⁻¹ ⁻² ×10ⁿ ∠ ⊥ ∥',
  ),
  Chemistry: cells(
    '→ ⟶ ⇌ ⇄ ↑ ↓ ⁺ ⁻ ²⁺ ²⁻ ³⁺ ³⁻ e⁻ δ⁺ δ⁻ ₂ ₃ ₄ ₅ ₆ ₇ ₙ · ≡ Δ ΔH ΔG ΔS ΔU E° K꜀ Kₚ Kₐ ° ℃ hν λ ν α β γ ⌬ ∝ ≈ ≤ ≥ ×10ⁿ',
  ),
};
