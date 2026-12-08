const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
export const quoteInText = (quote: string, text: string) => quote.trim().length > 0 && norm(text).includes(norm(quote));
