// MCPL. Words compared the way a person reads them: case, accents, punctuation and spacing do not matter.
export const fold = (text) => String(text ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
