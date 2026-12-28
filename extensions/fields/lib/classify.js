// MCPL. Decide which lexicon term a control is, from the facts HTML already gives.
// Pure: takes a plain description, so it runs the same in a browser, on a server and in a test.
// Order: a rule that makes a control person-only always wins over one that would make it assisted.

export function classifier(lexicon) {
  const { by_autocomplete, by_input_type, by_tag, secret_words } = lexicon.rules;
  const token = {};
  for (const [term, names] of Object.entries(by_autocomplete)) for (const name of names) token[name] = term;
  const words = new RegExp(`(^|[^a-z])(${secret_words})([^a-z]|$)`, "i");
  const strict = (term) => lexicon.terms[term].fill === "person-only";

  return function classify({ tag = "input", type = "text", autocomplete = "", name = "", id = "", label = "" }) {
    tag = tag.toLowerCase();
    type = (type || "text").toLowerCase();
    const found = [];
    for (const part of autocomplete.toLowerCase().split(/\s+/)) if (token[part]) found.push([token[part], "autocomplete"]);
    if (tag === "input" && by_input_type[type]) found.push([by_input_type[type], "type"]);
    if (by_tag[tag]) found.push([by_tag[tag], "tag"]);
    // Split camelCase and snake_case so "apiKey", "api_key" and "API key" all read the same.
    const text = [name, id, label].join(" ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");
    if (words.test(text)) found.push(["secret", "name"]);
    const [term, why] = found.find(([t]) => strict(t)) ?? found[0] ?? ["unknown", "none"];
    return { term, fill: lexicon.terms[term].fill, why };
  };
}
