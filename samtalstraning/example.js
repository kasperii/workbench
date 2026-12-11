// Ett färdigt exempelsamtal med återkoppling, så att man kan se hur tjänsten fungerar
// utan API-nyckel.

export const EXAMPLE = {
  scenarioId: "negativt-besked",
  challenges: ["Anna vill veta exakt varför den andra kandidaten valdes."],
  turns: [
    { who: "med", text: "Hej. Ja, jag antar att du vet varför jag ville ses.", mood: "avvaktande" },
    { who: "chef", text: "Hej Anna, tack för att du kom. Jag vill ge dig beskedet direkt: vi har valt en annan kandidat till projektledartjänsten.", coach: { skills: [], pitfalls: [], comment: "Tydligt och utan omsvep, precis som uppdraget kräver." } },
    { who: "med", text: "Okej. … Får jag fråga vem?", mood: "upprord" },
    { who: "chef", text: "Det blir Erik Sandell, som kommer utifrån. Men jag vill säga att du var en väldigt stark kandidat och att det var ett jämnt beslut.", coach: { skills: [], pitfalls: [], comment: "Ärligt svar. \"Jämnt beslut\" kan väcka fler frågor, var beredd att utforska dem." } },
    { who: "med", text: "Jämnt. Jag har drivit digitaliseringsprojektet i ett år utan titel. Vad har han som inte jag har?", mood: "upprord" },
    { who: "chef", text: "Han har formell erfarenhet av att leda större förändringsprojekt, och det vägde tungt. Och du vet ju att det är svårt att kombinera med kvällsmöten när man har små barn.", coach: { skills: [], pitfalls: ["argumenterar", "tolkar"], comment: "Kommentaren om barn och kvällsmöten värderar henne. Utforska hennes reaktion i stället för att förklara." } },
    { who: "med", text: "Så det var det. Jag har aldrig sagt att jag inte kan jobba kvällar när det behövs.", mood: "upprord" },
    { who: "chef", text: "Det där var klumpigt sagt av mig, förlåt. Det låter som att du känner att allt du har gjort inte syns.", coach: { skills: ["reflektion"], pitfalls: [], comment: "Fint att du reparerade, och reflektionen träffar det hon känner." } },
    { who: "med", text: "Ja. Det är precis så det känns. Jag har berättat för halva avdelningen att jag sökt.", mood: "ledsen" },
    { who: "chef", text: "Så utöver besvikelsen finns också något jobbigt i att andra vet om det.", coach: { skills: ["reflektion"], pitfalls: [], comment: "En fördjupad reflektion som ger henne utrymme. Bra tempo." } },
    { who: "med", text: "Mm. Och ärligt talat har jag börjat fundera på om jag har en framtid här över huvud taget.", mood: "ledsen" },
    { who: "chef", text: "Tack för att du säger det. Vad skulle behöva hända för att du skulle se en framtid här?", coach: { skills: ["bekraftelse", "oppen_fraga", "sjalvledarskap"], pitfalls: [], comment: "Du tar emot det svåra utan att försvara dig och låter henne formulera vägen framåt." } },
    { who: "med", text: "Jag vet inte. Att det jag gör faktiskt räknas, kanske. Att jag får ett formellt ansvar för något.", mood: "oppen" },
    { who: "chef", text: "Du har tagit stort ansvar för digitaliseringen och du vill att det ska synas och ge dig mandat. Vill du att vi ses igen om en vecka och tittar på hur det skulle kunna se ut?", coach: { skills: ["sammanfattning", "bekraftelse"], pitfalls: [], comment: "Sammanfattningen bekräftar hennes insats och leder mot ett konkret nästa steg." } },
    { who: "med", text: "Ja. Det vill jag. Men jag behöver smälta det här först.", mood: "lattad" },
  ],
  debrief: {
    overall: "Du lämnade beskedet tydligt redan i första repliken, vilket är svårt och viktigt. Mitt i samtalet halkade du in i att försvara beslutet och gjorde en värderande kommentar, men du reparerade det och växlade sedan till ett lyssnande läge som fick Anna att öppna sig.",
    oars: {
      open_questions: "Bara en öppen fråga, men den var avgörande: \"Vad skulle behöva hända för att du skulle se en framtid här?\" Fler sådana tidigare hade gett Anna mer utrymme.",
      affirmations: "Du bekräftade hennes ansvar för digitaliseringen mot slutet. Det hade kunnat komma tidigare, när hon själv lyfte det.",
      reflections: "Dina två reflektioner (\"det låter som att du känner att allt du har gjort inte syns\") var samtalets vändpunkt.",
      summaries: "En tydlig sammanfattning i slutet som samlade hennes behov och ledde till ett nästa steg.",
    },
    spirit: { respect: 4, partnership: 3, curiosity: 3, autonomy: 4, non_judging: 2 },
    spirit_comment: "Grundhållningen var respektfull, men kommentaren om barn och kvällsmöten var dömande och kostade förtroende.",
    resistance: { listened_first: "delvis", avoided_arguing: "delvis", explored_perspective: "ja", showed_understanding: "ja", own_solutions: "delvis" },
    self_leadership: { ideas: "delvis", solutions: "nej", motives: "ja", decisions: "nej", next_steps: "delvis" },
    style: 58,
    trust_builders: "Att du bad om ursäkt direkt och sedan lyssnade utan att försvara dig.",
    strongest_skill: "Reflektioner. De fick Anna att känna sig förstådd och ledde till att hon berättade om sina tankar på att sluta.",
    train_next: "Att stanna kvar i utforskandet när medarbetaren ifrågasätter beslutet, i stället för att förklara och motivera.",
    moments: [
      { turn: 3, kind: "alternativ", quote: "Och du vet ju att det är svårt att kombinera med kvällsmöten när man har små barn.", comment: "Här värderade du Anna och gav henne ett nytt skäl att känna sig orättvist behandlad.", try_instead: "Det låter som att du undrar om din erfarenhet har vägts in ordentligt. Berätta mer." },
      { turn: 4, kind: "styrka", quote: "Det där var klumpigt sagt av mig, förlåt. Det låter som att du känner att allt du har gjort inte syns.", comment: "En snabb reparation följd av en träffande reflektion. Det vände samtalet.", try_instead: "" },
      { turn: 6, kind: "styrka", quote: "Vad skulle behöva hända för att du skulle se en framtid här?", comment: "Du tog emot något laddat utan att bli defensiv och lämnade svaret hos henne.", try_instead: "" },
    ],
    hidden_agenda_revealed: true,
    hidden_agenda_comment: "Anna har börjat titta på jobb hos en annan arbetsgivare. Det kom fram när du slutade förklara och började reflektera hennes känslor.",
  },
};
