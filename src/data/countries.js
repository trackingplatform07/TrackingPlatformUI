// Country names built into the browser, used when the online country service
// (restcountries.com) cannot be reached.
export function browserCountryNames() {
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const list = [];
    for (const a of letters) {
      for (const b of letters) {
        const name = names.of(a + b);
        if (name && name !== a + b && !/unknown/i.test(name)) list.push(name);
      }
    }
    return [...new Set(list)].sort((first, second) => first.localeCompare(second));
  } catch {
    return [];
  }
}
