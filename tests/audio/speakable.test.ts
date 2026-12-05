import { expect, test } from 'vitest'
import { respeltFor, speakable } from '../../src/audio/speakable.ts'

/**
 * The words Piper's Thorsten is given for a text: what these tests were
 * first written for (Piper, ticket #5 onwards). Azure's voices are given the
 * same text without Piper's respellings (the tests at the end).
 */
const saidByThorsten = (text: string) => respeltFor('thorsten', speakable(text))
/** The words Azure's Mia is given. */
const saidByMia = (text: string) => respeltFor('mia', speakable(text))

/**
 * Piper reads "14:35 Uhr" as "14 Uhr 5 und 30 Uhr" (ticket #5), so every
 * number is written as words before it is spoken. The expected words are
 * written out by hand.
 */

test('a sentence without numbers is spoken as written, with its spaces tidied', () => {
  expect(saidByThorsten('  Ich wohne\n in Berlin. ')).toBe('Ich wohne in Berlin.')
})

test.each([
  ['Sie ist 0 Jahre alt.', 'Sie ist null Jahre alt.'],
  ['Ich zähle bis 1.', 'Ich zähle bis eins.'],
  ['Meine Großmutter ist 85 Jahre alt.', 'Meine Großmutter ist fünfundachtzig Jahre alt.'],
  ['Wir sind 12 Leute.', 'Wir sind zwölf Leute.'],
  ['Er ist 17.', 'Er ist siebzehn.'],
  ['Das sind 21 Euro.', 'Das sind einundzwanzig Euro.'],
  ['Das Haus hat 30 Fenster.', 'Das Haus hat dreißig Fenster.'],
  ['Der Weg ist 100 Meter lang.', 'Der Weg ist hundert Meter lang.'],
  ['Es kostet 101 Euro.', 'Es kostet hunderteins Euro.'],
  ['Es kostet 365 Euro.', 'Es kostet dreihundertfünfundsechzig Euro.'],
  ['Hier wohnen 2500 Menschen.', 'Hier wohnen zweitausendfünfhundert Menschen.'],
  ['Hier wohnen 2.500 Menschen.', 'Hier wohnen zweitausendfünfhundert Menschen.'],
  ['Die Stadt hat 41000 Einwohner.', 'Die Stadt hat einundvierzigtausend Einwohner.'],
  ['Berlin hat 3700000 Einwohner.', 'Berlin hat drei Millionen siebenhunderttausend Einwohner.'],
  ['Das kostet 1000000 Euro.', 'Das kostet eine Million Euro.'],
])('the number in "%s" is spoken as a word', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test.each([
  ['Ich bin 1990 geboren.', 'Ich bin neunzehnhundertneunzig geboren.'],
  ['Im Jahr 2024 ziehe ich um.', 'Im Jahr zweitausendvierundzwanzig ziehe ich um.'],
])('a year in "%s" is spoken as a year', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test.each([
  ['Hier wohnen 1500 Menschen.', 'Hier wohnen tausendfünfhundert Menschen.'],
  ['Der Saal hat 1200 Plätze.', 'Der Saal hat tausendzweihundert Plätze.'],
])('a number from 1100 to 1999 before a noun in "%s" is a count, not a year', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test.each(['Ich habe 1 Bruder.', 'Ich habe 1 Schwester.'])(
  'a 1 before a noun in "%s" stays a digit, since its ending depends on the noun',
  (written) => {
    expect(saidByThorsten(written)).toMatch(/\d/)
  },
)

test.each([
  ['Der Zug fährt um 14:35 Uhr.', 'Der Zug fährt um vierzehn Uhr fünfunddreißig.'],
  ['Der Zug fährt um 14.35 Uhr.', 'Der Zug fährt um vierzehn Uhr fünfunddreißig.'],
  ['Wir treffen uns um 8:05.', 'Wir treffen uns um acht Uhr fünf.'],
  ['Der Kurs beginnt um 9:00 Uhr.', 'Der Kurrs beginnt um neun Uhr.'],
  ['Ich komme um 1 Uhr.', 'Ich komme um ein Uhr.'],
  ['Wir essen um 12 Uhr.', 'Wir essen um zwölf Uhr.'],
])('the time in "%s" is spoken as a time', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test.each([
  ['Der Kaffee kostet 3,50 €.', 'Der Kaffee kostet drei Euro fünfzig.'],
  ['Der Kaffee kostet 3,50 Euro.', 'Der Kaffee kostet drei Euro fünfzig.'],
  ['Das Brot kostet 1 €.', 'Das Brot kostet ein Euro.'],
  ['Das Ticket kostet 12 €.', 'Das Ticket kostet zwölf Euro.'],
  ['Es ist 2,5 Kilometer weit.', 'Es ist zwei Komma fünf Kilometer weit.'],
  ['Alles ist 20 % billiger.', 'Alles ist zwanzig Prozent billiger.'],
  ['Alles ist 20% billiger.', 'Alles ist zwanzig Prozent billiger.'],
])('the amount in "%s" is spoken with its unit', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test.each([
  ['Ich komme am 3. Mai.', 'Ich komme am dritten Mai.'],
  ['Heute ist der 1. März.', 'Heute ist der erste März.'],
  ['Wir fahren vom 7. Juli bis zum 20. Juli.', 'Wir fahren vom siebten Juli bis zum zwanzigsten Juli.'],
  ['Mein Geburtstag ist am 31. Dezember.', 'Mein Geburtstag ist am einunddreißigsten Dezember.'],
  // At the start of a sentence (#51: "Am 25. Juli" was "am fünfundzwanzigste").
  ['Am 25. Juli habe ich Geburtstag.', 'Am fünfundzwanzigsten Juli habe ich Geburtstag.'],
  ['Vom 7. Juli an bin ich weg.', 'Vom siebten Juli an bin ich weg.'],
  // A range (#51: "bis 5. Mai").
  ['Die Anmeldung geht bis 5. Mai.', 'Die Anmeldung geht bis fünften Mai.'],
  ['Wir fahren vom 3. bis 5. Mai weg.', 'Wir fahren vom dritten bis fünften Mai weg.'],
  ['Wir fahren vom 3. bis zum 5. Mai weg.', 'Wir fahren vom dritten bis zum fünften Mai weg.'],
  ['Der Kurs ist vom 3.–5. Mai.', 'Der Kurrs ist vom dritten bis fünften Mai.'],
])('the date in "%s" is spoken with an ordinal', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test.each([
  // #64: "im 3. Stock" was "im drei Stock".
  ['Ich wohne im 3. Stock.', 'Ich wohne im dritten Stock.'],
  ['Im 2. Stock ist das Büro.', 'Im zweiten Stock ist das Büro.'],
  ['Ich bin zum 1. Mal in Wien.', 'Ich bin zum ersten Mal in Wien.'],
  ['Wir treffen uns am 2. Tag.', 'Wir treffen uns am zweiten Tag.'],
  ['Er fährt jeden 2. Tag Rad.', 'Er fährt jeden zweiten Tag Rad.'],
  ['Der 3. Stock ist neu.', 'Der dritte Stock ist neu.'],
  ['Das ist die 2. Klasse.', 'Das ist die zweite Klasse.'],
  ['Das 1. Kapitel ist leicht.', 'Das erste Ka-pittel ist leicht.'],
  ['Mein Sohn ist in der 4. Klasse.', 'Mein Sohn ist in der vierten Klasse.'],
  ['Sie gewinnt den 1. Preis.', 'Sie gewinnt den ersten Preis.'],
])('the ordinal before a noun in "%s" is spoken with the ending of its place', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test.each([
  ['Mein Sohn ist 3. Seine Schwester ist 5.', 'Mein Sohn ist drei. Seine Schwester ist fünf.'],
  ['Ich zähle bis 3. Dann komme ich.', 'Ich zähle bis drei. Dann komme ich.'],
])('a number that ends a sentence in "%s" is no ordinal, although a capital follows', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test('a number in a form this does not know stays as written, so the content check can name it', () => {
  expect(saidByThorsten('Wir treffen uns am 3.5.2025.')).toMatch(/\d/)
})

/**
 * Words the voice says wrong however they stand (heard with whisper on the
 * audio of ticket #77) are respelt for the voice only: the table in
 * src/audio/pronunciations.ts. The respellings were checked with Piper's own
 * phonemes.
 */
test.each([
  ['der ICE', 'der I C E'],
  ['Ich fahre mit dem ICE nach Köln.', 'Ich fahre mit dem I C E nach Köln.'],
  ['fit', 'fitt'],
  ['Ich bin wieder fit.', 'Ich bin wieder fitt.'],
  ['der Hals', 'der Halls'],
  ['Mein Hals tut weh.', 'Mein Halls tut weh.'],
  ['Fit bleiben ist schwer.', 'Fitt bleiben ist schwer.'],
  ['Der ICE-Zug ist voll.', 'Der I C E-Zug ist voll.'],
  // #79: the voice stresses the first syllable of these, or garbles it.
  ['Latein ist schwer.', 'La-tein ist schwer.'],
  ['in der Cafeteria', 'in der Kaffeterihja'],
  ['das Sekretariat', 'das Sekretarijat'],
  // #89: "chaotisch" is said with [ʃ], "seitdem" with the stress on "seit" and a weak "dem".
  ['Ich bin eher chaotisch.', 'Ich bin eher kaotisch.'],
  ['Seitdem ich hier wohne, bin ich froh.', 'Seit deem ich hier wohne, bin ich froh.'],
  ['Wir sind seitdem Freunde.', 'Wir sind seit deem Freunde.'],
  // #88: the voice stresses the first syllable of these, or says chic with a long i.
  ['das Kostüm', 'das Koss-tüm'],
  ['Bitte geben Sie Ihre Jacke an der Garderobe ab.', 'Bitte geben Sie Ihre Jacke an der Garde-robe ab.'],
  ['Sie kann gut mit Kindern umgehen.', 'Sie kann gut mit Kindern ummgehen.'],
  ['Du siehst richtig chic aus.', 'Du siehst richtig schick aus.'],
  // #90: wrong stress, a schwa that is not there, and an English [sk].
  ['ein Kurs für Senioren', 'ein Kurrs für Senjoren'],
  ['Die Zahncreme ist leer.', 'Die Zahnkreem ist leer.'],
  ['Beim Skifahren', 'Beim Schifahren'],
  ['eine Diät', 'eine Di-ät'],
  ['Ein Sozialarbeiter hilft.', 'Ein So-zial-arbeiter hilft.'],
  // #92: loanwords said the German way ("Buffet" as "Buffett", "Steak" as "Stee-ak"), and floor short forms.
  ['die Etage', 'die E-taasche'],
  ['das Buffet', 'das Büfett'],
  ['Möchten Sie noch ein Dessert?', 'Möchten Sie noch ein Dessär?'],
  ['das Abonnement', 'das Abonne-mang'],
  ['der Salon', 'der Sa-long'],
  ['der Kakao', 'der Ka-kau'],
  ['das Steak', 'das Stejk'],
  ['der Ketchup', 'der Ketschap'],
  ['das Sandwich', 'das Sändwitsch'],
  ['das Müsli', 'das Mühsli'],
  ['die Nachspeise', 'die Nachschpeise'],
  ['der Kunststoff', 'der Kunstschtoff'],
  ['die Buchhandlung', 'die Buch-handlung'],
  ['Die Rezeption ist im EG, gleich links.', 'Die Rezeption ist im Erd-geschoss, gleich links.'],
  ['Die Praxis ist im zweiten OG.', 'Die Praxis ist im zweiten Ober-geschoss.'],
  ['Die Garage ist im UG.', 'Die Garage ist im Untergeschoss.'],
  // #99: an English j, letters spelt out, and stress the voice puts on the wrong syllable.
  ['Ich zahle das Geld auf mein Sparbuch ein.', 'Ich zahle das Geld auf mein Spar-buch ein.'],
  ['In den Ferien jobbt Lukas in einem Café.', 'In den Ferien dschobbt Lukas in einem Café.'],
  ['jobben', 'dschobben'],
  ['Kann ich mit der ec-Karte bezahlen?', 'Kann ich mit der E-Zeh-Karte bezahlen?'],
  ['die Chipkarte', 'die Tschipkarte'],
  ['die Mehrwertsteuer', 'die Mehrwert-steuer'],
  ['der Konsum', 'der Konsuhm'],
  ['der Rabatt', 'der Ra-batt'],
  ['das Asyl', 'das A-syl'],
  ['der Reporter', 'der Re-porter'],
  ['Die Reporterin berichtet vom Bahnhof.', 'Die Re-porterin berichtet vom Bahnhof.'],
  ['ein echter Profi', 'ein echter Proh-fi'],
  ['Unser Azubi macht seine Prüfung.', 'Unser Azuhbi macht seine Prüfung.'],
  // #94: the voice stresses the first syllable of these, or reads "sch" in Berufsschule as "s-ch".
  ['Ich studiere jetzt im dritten Semester Informatik.', 'Ich studiere jetzt im dritten Se-mester Informatik.'],
  ['Im Seminar lesen wir einen Text.', 'Im Semi-nar lesen wir einen Text.'],
  ['die Recherche', 'die Re-scherrsche'],
  ['Er ist in der Berufsschule.', 'Er ist in der Berufs-schule.'],
  // #97: an English loanword read the German way.
  ['Homeoffice hat Vorteile.', 'Hohm-offis hat Vorteile.'],
  ['Ich arbeite im Homeoffice.', 'Ich arbeite im Hohm-offis.'],
  // #96: the voice stresses the wrong syllable of these.
  ['Ich finde sie nirgendwo.', 'Ich finde sie nirgendwoh.'],
  ['Hinterher ist man klüger.', 'Hinterheer ist man klüger.'],
  ['Ich fahre sowieso.', 'Ich fahre so-wie-so.'],
  ['Der Unterschied ist minimal.', 'Der Unterschied ist mini-mal.'],
  ['Maximal acht Personen.', 'Maxi-mal acht Personen.'],
  // #104: English loanwords read the German way, and stress on the wrong syllable.
  ['Das Konzert kommt heute Abend live im Radio.', 'Das Konzert kommt heute Abend leif im Radio.'],
  ['Mein Vater hört am liebsten Jazz.', 'Mein Vater hört am liebsten Dschäss.'],
  ['der Spot', 'der Spott'],
  ['die Castingshow', 'die Kasting-Schoh'],
  ['Im Chat haben wir einen Termin gefunden.', 'Im Tschätt haben wir einen Termin gefunden.'],
  ['Ich habe es gegoogelt.', 'Ich habe es geguhgelt.'],
  ['googeln', 'guhgeln'],
  ['mailen', 'mehlen'],
  ['Ich checke kurz meine E-Mails.', 'Ich tschecke kurz meine E-Mails.'],
  ['checken', 'tschecken'],
  ['ein großer Hit', 'ein großer Hitt'],
  ['das Puzzle', 'das Passel'],
  ['das Smartphone', 'das Smart-fohn'],
  ['Der Trainer ist zufrieden.', 'Der Träner ist zufrieden.'],
  ['die Mobilbox', 'die Mobil-box'],
  ['die Reportage', 'die Repor-tahsche'],
  ['die Annonce', 'die Annongse'],
  ['Im Hotel gibt es Broschüren.', 'Im Hotell gibt es Bro-schüren.'],
  ['die Broschüre', 'die Bro-schüre'],
  ['der Profisportler', 'der Proh-fi-Sportler'],
  ['die Kassette', 'die Kass-ette'],
  ['das Kapitel', 'das Ka-pittel'],
  ['ein neuer Rekord', 'ein neuer Re-kort'],
  ['faulenzen', 'faulentzen'],
  ['Stilistisch ist der Text gut.', 'Stihlistisch ist der Text gut.'],
  ['faxen', 'fakßen'],

  // #101: English loanwords read as German, a stress on the wrong syllable, "Geh" and "Fuß" read short.
  ['Am Wochenende fahre ich Mountainbike.', 'Am Wochenende fahre ich Maunten-beik.'],
  ['Der Steward und die Stewardess', 'Der Stiu-ard und die Stiuar-dess'],
  ['Wir campen im Camp. Wir haben gecampt.', 'Wir kämpen im Kämp. Wir haben gekämpt.'],
  ['das Souvenir', 'das Suwe-nier'],
  ['Die Giraffe und der Pinguin. Pinguine schwimmen.', 'Die Gi-raffe und der Pinggu-ien. Pinggu-iene schwimmen.'],
  ['die Distanz', 'die Diss-tanz'],
  ['auf dem Gehsteig in der Einbahnstraße', 'auf dem Geh-steig in der Einbahn-straße'],
  ['Der Fußgänger geht in die Fußgängerzone.', 'Der Fuhs-gänger geht in die Fuhs-gängerzone.'],
  // #110: an abbreviation read as a diphthong, and a stress on the wrong syllable.
  ['Polen ist in der EU.', 'Polen ist in der E U.'],
  ['die EU', 'die E U'],
  ['In meinem Kurs sind drei Ukrainer.', 'In meinem Kurrs sind drei Ukra-ihner.'],
  // #107: the voice stresses the last syllable of vergeblich.
  ['Wir haben vergeblich auf den Bus gewartet.', 'Wir haben verrgeeplich auf den Bus gewartet.'],
  // #111: "Abschieds" read as "ab-skids".
  ['Wir planen eine Abschiedsparty.', 'Wir planen eine Abschieds-Party.'],
  // #117: a dropped h, a long e in "Gemüse", and stresses on the wrong syllable.
  ['auf dem Kunsthandwerkermarkt', 'auf dem Kunst-Handwerkermarkt'],
  ['Gemüsesuppe und Gemüsegerichte', 'Gemüse-suppe und Gemüse-gerichte'],
  ['Hier sehen Sie die Kakaobohnen.', 'Hier sehen Sie die Kakau-bohnen.'],
  ['wegen der Hygiene', 'wegen der Hügi-ehne'],
  ['Die Kartons bringen wir.', 'Die Kar-tongs bringen wir.'],
  ['sogar zwei Papageien', 'sogar zwei Papa-geien'],
  // #122: English "Ranger", French-English "Rallye", and wrong vowels in three German words.
  ['Ich arbeite als Ranger. Es gibt eine Rallye.', 'Ich arbeite als Rehndscher. Es gibt eine Ralli.'],
  [
    'Die Matheprüfung ist im Gemeindehaus. Wir sehen Kraniche.',
    'Die Mathe-Prüfung ist im Gemeinde-Haus. Wir sehen Krahniche.',
  ],
  // #121: English "Job" and "Team" read as German, a long e in "Grippe", wrong stresses in compounds.
  ['Die Jobmesse ist am Samstag.', 'Die Dschobmesse ist am Samstag.'],
  ['die Teambesprechung mit meinen Teamleitern', 'die Tiehmbesprechung mit meinen Tiehmleitern'],
  ['wegen der vielen Grippefälle', 'wegen der vielen Grippe-fälle'],
  ['Bringen Sie Ihre Versichertenkarte mit.', 'Bringen Sie Ihre Versicherten-karte mit.'],
  ['mit Ihrem Mitarbeiterausweis', 'mit Ihrem Mitarbeiter-ausweis'],
  ['am Stand der Arbeitsagentur im Erdgeschoss', 'am Stand der Arbeits-agentur im Erd-geschoss'],
  ['Es ist nur eine Zerrung.', 'Es ist nur eine Zärrung.'],
  ['eine Patin oder einen Paten', 'eine Pahtin oder einen Paten'],
  // The sweep before ready (#39): a short ö, a long u, the stress after zu- and in loanwords.
  ['Das ist die größte Stadt.', 'Das ist die gröhßte Stadt.'],
  ['am größten, die zweitgrößte', 'am gröhßten, die zweitgröhßte'],
  ['Der Kurs beginnt morgen.', 'Der Kurrs beginnt morgen.'],
  ['Ich mache einen Deutschkurs.', 'Ich mache einen Deutschkurrs.'],
  ['Ich komme aus meinem Englischkurs.', 'Ich komme aus meinem Englischkurrs.'],
  ['der Intensivkurs', 'der Intensiv-kurrs'],
  ['Das war ein Zufall.', "Das war ein Zu'fall."],
  ['Ich habe sie zufällig getroffen.', "Ich habe sie zu'fällig getroffen."],
  ['Ich kann dem nicht zustimmen.', "Ich kann dem nicht zu'schtimmen."],
  ['In Zukunft lerne ich mehr.', "In Zu'kunft lerne ich mehr."],
  ['Die Zutaten sind frisch.', "Die Zu'tahten sind frisch."],
  ['Ich muss dir widersprechen.', 'Ich muss dir wiedersprechen.'],
  ['Kritik ist wichtig.', 'Kritique ist wichtig.'],
  ['Das Hotel ist neu. Die Hotels sind voll.', 'Das Hotell ist neu. Die Hotells sind voll.'],
  ['Ich gehe joggen.', 'Ich gehe dschoggen.'],
  ['Andererseits ist es teuer.', 'Anderer-seits ist es teuer.'],
  // #120: "Westend" read as "Westen-t", "Toaster" with two vowels, "Kapitän" stressed on "Ka".
  ['Ich wohne im Westend.', 'Ich wohne im West-end.'],
  ['Der Toaster ist kaputt.', 'Der Tohster ist kaputt.'],
  ['Hier spricht Ihr Kapitän.', 'Hier spricht Ihr Kappi-tän.'],
  // #124: "st" and "sp" inside a compound read without "sch", "nsh" read as "nsch", "Fuß" read short.
  ['Die Ringstraße ist gesperrt.', 'Die Ring-straße ist gesperrt.'],
  ['Die Stadtsparkasse spendet.', 'Die Stadt-sparkasse spendet.'],
  ['unser Vereinsheim', 'unser Vereins-heim'],
  ['im Fußballverein', 'im Fuhsball-verein'],
  // Found by mock exam 5 (#124): "st" read as [st], a short ö and [k] for "ch", an ü for "y".
  ['Das Auto ist in der Werkstatt.', 'Das Auto ist in der Werkschtatt.'],
  ['Wir gehen in die Innenstadt.', 'Wir gehen in die Innenschtadt.'],
  ['Die Kostüme sind bunt.', 'Die Koss-tüme sind bunt.'],
  ['Meine Hobbys sind Lesen und Kochen.', 'Meine Hobbis sind Lesen und Kochen.'],
  ['Antworten Sie möglichst schnell.', 'Antworten Sie möhklichßt schnell.'],
  // #123: English loanwords read as German, and a long e in "-erinnen".
  ['Ich rufe bei der Hotline an.', 'Ich rufe bei der Hottlein an.'],
  ['Ich habe ein Abo beim Streamingdienst.', 'Ich habe ein Abo beim Striemingdienst.'],
  ['Alle Mitarbeiterinnen sind im Gespräch.', 'Alle Mitarbeiterrinnen sind im Gespräch.'],
])('a word the voice misreads in "%s" is respelt for the voice', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test.each(['Ich habe Halsschmerzen.', 'Er geht ins Fitnessstudio.', 'Sie ist fitter als ich.', 'Der Iceberg.'])(
  'only the whole word is respelt, not a word it is part of: "%s" is spoken as written',
  (written) => {
    expect(saidByThorsten(written)).toBe(written)
  },
)

/**
 * Piper spells an abbreviation out letter by letter, or worse: "z. B." comes
 * out as "zett. Beh." and "usw." as "usf". A German reader says the words it
 * stands for, so the voice does too (ticket #79).
 */
test.each([
  ['z. B.', 'zum Beispiel'],
  ['Ich esse gern Obst, z. B. Äpfel und Bananen.', 'Ich esse gern Obst, zum Beispiel Äpfel und Bananen.'],
  ['Ich esse gern Obst, z.B. Äpfel.', 'Ich esse gern Obst, zum Beispiel Äpfel.'],
  ['d. h.', 'das heißt'],
  ['Der Kurs ist am Wochenende, d. h. am Samstag.', 'Der Kurrs ist am Wochenende, das heißt am Samstag.'],
  ['usw.', 'und so weiter'],
  ['Im Koffer sind Hosen, Hemden, Socken usw.', 'Im Koffer sind Hosen, Hemden, Socken und so weiter.'],
  ['bzw.', 'beziehungsweise'],
  ['Kreuzen Sie a bzw. b an.', 'Kreuzen Sie a beziehungsweise b an.'],
  ['vgl.', 'vergleiche'],
  ['etc.', 'ett zetera'],
  ['Wir brauchen Brot, Milch etc.', 'Wir brauchen Brot, Milch ett zetera.'],
  ['Z. B. Äpfel.', 'Zum Beispiel Äpfel.'],
  // #82: the bare headword "ca." comes out as "Ka".
  ['ca.', 'circa'],
  ['Die Fahrt dauert ca. zwei Stunden.', 'Die Fahrt dauert circa zwei Stunden.'],
  ['Es kostet ca. 10 Euro.', 'Es kostet circa zehn Euro.'],
  // #113: "o.k." comes out as "o-ka", [oːkˈɑː].
  ['o.k.', 'o-keh'],
  ['Ist es o.k., wenn ich das Fenster aufmache?', 'Ist es o-keh, wenn ich das Fenster aufmache?'],
])('the abbreviation in "%s" is spoken as its words', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

test('a letter with a full stop that is no abbreviation is left as written', () => {
  expect(saidByThorsten('Das ist Herr Z. Bauer.')).toBe('Das ist Herr Z. Bauer.')
})

/**
 * Piper drops an ellipsis and runs the words on each side into one ("Liebe …,
 * lieber …," came out as one word, [lˈiːbəlˈiːbɜ]), so a gap left for words
 * is spoken as a short pause, a comma, and as nothing at the start or the end.
 */
test.each([
  ['Liebe …, lieber …,', 'Liebe, lieber'],
  ['Guten Tag, Frau …,', 'Guten Tag, Frau'],
  ['Erstens …, zweitens …', 'Erstens, zweitens'],
  ['…, denn …', 'denn'],
  ['Ich lade dich zu … ein.', 'Ich lade dich zu, ein.'],
  ['Am … kann ich leider nicht, aber am … geht es.', 'Am, kann ich leider nicht, aber am, geht es.'],
  ['Herzlichen Glückwunsch zum …!', 'Herzlichen Glückwunsch zum!'],
  ['Stell dir vor, …!', 'Stell dir vor!'],
  ['Hast du Lust, … zu …?', 'Hast du Lust, zu?'],
  ['Jetzt zu deiner Frage: …', 'Jetzt zu deiner Frage:'],
  ['Dein … / Deine …', 'Dein, / Deine'],
  ['Moment mal ... Sandra?', 'Moment mal, Sandra?'],
])('the gap "…" in "%s" is a pause, not words run together', (written, spoken) => {
  expect(saidByThorsten(written)).toBe(spoken)
})

/**
 * Azure's voices read German as German speakers do, loanwords and stress
 * included (ticket #246), so they get the plain words: Piper's respellings
 * would make them worse ("Smart-fohn", "Passel"). Abbreviations and numbers
 * are written out for every voice.
 */
test.each([
  ['Ich gehe joggen.', 'Ich gehe joggen.'],
  ['Der Kurs beginnt um 9:00 Uhr.', 'Der Kurs beginnt um neun Uhr.'],
  ['Mein Smartphone ist kaputt.', 'Mein Smartphone ist kaputt.'],
  ['Ich bin wieder fit.', 'Ich bin wieder fit.'],
  ['Wir fahren mit dem ICE.', 'Wir fahren mit dem ICE.'],
  ['Ich esse gern Obst, z. B. Äpfel.', 'Ich esse gern Obst, zum Beispiel Äpfel.'],
  ['Es kostet ca. 10 Euro.', 'Es kostet circa zehn Euro.'],
  ['Im Koffer sind Hosen, Socken usw.', 'Im Koffer sind Hosen, Socken und so weiter.'],
  ['Wir brauchen Brot, Milch etc.', 'Wir brauchen Brot, Milch et cetera.'],
  ['Ist es o.k., wenn ich das Fenster aufmache?', 'Ist es okay, wenn ich das Fenster aufmache?'],
  // Heard with Azure's speech recogniser on ticket #246: the floors on signs are read out in full, as
  // Piper says them, and a slash between two choices is a pause, not "Schrägstrich".
  ['Die Rezeption ist im EG, gleich links.', 'Die Rezeption ist im Erdgeschoss, gleich links.'],
  ['das OG', 'das Obergeschoss'],
  ['das UG', 'das Untergeschoss'],
  ['Dein … / Deine …', 'Dein, Deine'],
])('an Azure voice is given "%s" with plain words', (written, said) => {
  expect(saidByMia(written)).toBe(said)
})

test('the text kept with the audio is the same for every voice: abbreviations and numbers written out, nothing respelt', () => {
  expect(speakable('Der Kurs ist z. B. um 9:00 Uhr.')).toBe('Der Kurs ist zum Beispiel um neun Uhr.')
})
