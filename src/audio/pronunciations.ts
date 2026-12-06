/**
 * How a text is written for the voice that says it, so that the voice says
 * it right. Only what the voice is given changes, never the text the learner
 * sees.
 *
 * `ABBREVIATIONS` are said in full by every voice: `speakable` writes them
 * out, with the numbers, before any voice is chosen. Each voice engine then
 * has a table of its own (`RESPELLINGS`), applied by `respeltFor`: Piper
 * misreads many words and reads English loanwords as German, so its table is
 * long; Azure's voices read German as German speakers do (ticket #246), so
 * theirs holds only what was heard wrong in them.
 *
 * An entry is matched where it stands whole, as written here or with a
 * capital at the start of a sentence ("Fit bleiben …", "Z. B. …"); a longer
 * word it is part of ("Halsschmerzen", "fitter") is left alone, but a hyphen
 * ends a word ("ICE-Zug"). A space in an entry may be missing in the text
 * ("z.B."). An abbreviation that ends the text keeps the full stop that ends
 * the sentence.
 *
 * Add an entry when a voice slips on a word every time (a slip on one item
 * only is `--redo <key>`), with the ticket where it was heard; check it first
 * as content/README.md says ("Audio of the German").
 *
 * The audio key is a hash of the words a voice is given, so adding or
 * changing an entry gives new audio to exactly the items that hold it, in
 * the voices of that engine: run `pnpm audio:generate` afterwards and commit
 * the new files.
 */
import type { VoiceEngine } from '../content-model/audio.ts'

/** Abbreviations every voice says in full (#79; #82: the bare headword "ca." came out as "Ka" in Piper). */
export const ABBREVIATIONS: Readonly<Record<string, string>> = {
  'z. B.': 'zum Beispiel',
  'd. h.': 'das heißt',
  'usw.': 'und so weiter',
  'bzw.': 'beziehungsweise',
  'vgl.': 'vergleiche',
  'ca.': 'circa',
}

/**
 * What Azure's voices say wrong. They are given the plain words otherwise.
 * "etc." and "o.k." are written out as a German reader says them.
 */
export const AZURE_RESPELLINGS: Readonly<Record<string, string>> = {
  'etc.': 'et cetera',
  'o.k.': 'okay',
  // #246: the floors on signs and in flat adverts are read out in full, as Piper says them; Azure
  // spells them as letters ("E G").
  EG: 'Erdgeschoss',
  OG: 'Obergeschoss',
  UG: 'Untergeschoss',
  // #246: a slash between two choices ("Dein … / Deine …", a gap is a comma) is read as a word;
  // the comma before it is the pause.
  ' /': '',
}

/**
 * What Piper's voices say wrong, and a spelling Piper reads right. (Piper
 * also takes raw phonemes in double brackets, but `[[ latˈaɪn ]]` came out
 * as "Warte ein!", so keep to spellings. A hyphen gives each part a stress;
 * an apostrophe stresses only the part before it, "Zu'fall".)
 */
export const PIPER_RESPELLINGS: Readonly<Record<string, string>> = {
  // #79: Piper spells abbreviations out ("z. B." as "zett. Beh."), and "et cetera" comes out as
  // "et keetera"; these two words give [ɛt ˈtseːtəra].
  'etc.': 'ett zetera',
  // #113: "o.k." comes out as "o-ka", [oːkˈɑː]; the hyphen gives [ˈoːkˈeː], the German "okay".
  'o.k.': 'o-keh',

  // #77: alone ("der ICE") the voice says "Ike"; as three letters whisper hears "ICE" in both voices.
  ICE: 'I C E',
  // #77: said with a long i, [fiːt]; "fitt" gives the short [fɪt].
  fit: 'fitt',
  // #77: said with a long a, [haːls]; "Halls" gives the short [hals]. Kerstin still says it
  // unclearly ("Herz"), in every spelling tried.
  Hals: 'Halls',
  // #79: stressed on the first syllable only; the hyphen stresses "tein" too.
  Latein: 'La-tein',
  // #79: stressed on the first syllable; this spelling stresses "ri" as German does.
  Cafeteria: 'Kaffeterihja',
  // #79: Thorsten says "das Sekretariat" as "das ist der Kriteriat"; the j keeps it whole.
  Sekretariat: 'Sekretarijat',
  // #89: said with [ʃ], [ʃaˈoːtɪʃ]; "kaotisch" gives [kaˈoːtɪʃ].
  chaotisch: 'kaotisch',
  // #89: said [ˈzaɪtdəm], stress on "seit" and a weak "dem"; "seit deem" gives [zaɪt ˈdeːm].
  seitdem: 'seit deem',
  // #88: said [ˈkɔʃtyːm], stressed first and with "scht"; the hyphen gives [kɔsˈtyːm].
  Kostüm: 'Koss-tüm',
  // #88: stressed on the first syllable; the hyphen stresses "ro" as German does.
  Garderobe: 'Garde-robe',
  // #88: stressed on "geh", as the other verb "umgehen" (to avoid); this spelling stresses "um".
  umgehen: 'ummgehen',
  // #88: said with a long i, [ʃiːk]; "schick" gives the short [ʃɪk].
  chic: 'schick',
  // #90: stressed on the first syllable ("SEE-nioren"); the j gives [zɛnˈjoːrən].
  Senioren: 'Senjoren',
  // #90: "Creme" comes out with a final schwa, [kreːmə]; this spelling gives [kreːm].
  Zahncreme: 'Zahnkreem',
  // #90: read with [sk] as in English; German says [ʃiː].
  Skifahren: 'Schifahren',
  // #90: stressed on the first syllable; the hyphen stresses "ät" too.
  Diät: 'Di-ät',
  // #90: stressed on "So"; the hyphens stress "zial" and "arbeiter" as German does.
  Sozialarbeiter: 'So-zial-arbeiter',

  // #92: the short forms of the floors on signs and in flat adverts are read out in full, as
  // "z. B." is; "Erdgeschoss" alone comes out as [ɛɾdɡˈɛʃɔs], the hyphen gives the long e.
  EG: 'Erd-geschoss',
  OG: 'Ober-geschoss',
  UG: 'Untergeschoss',
  // #92: loanwords that the voice says letter by letter in the German way. "Etage" comes out as
  // [ˈeːtɑːɡə], "Buffet" as [bˈʊfət], "Dessert" as [dˈɛsɜt], "Steak" as [ʃtˈeːɑːk], "Ketchup" as
  // [kˈɛtʃuːp], "Sandwich" as [zˈandvɪç], "Kakao" as [kˈɑkaˌoː]; the spellings give the sounds
  // ("Büfett" is also a German spelling), a hyphen moves the stress off the first syllable.
  Etage: 'E-taasche',
  Buffet: 'Büfett',
  Dessert: 'Dessär',
  Abonnement: 'Abonne-mang',
  Salon: 'Sa-long',
  Kakao: 'Ka-kau',
  Steak: 'Stejk',
  Ketchup: 'Ketschap',
  Sandwich: 'Sändwitsch',
  // #92: said with a short ü, [mˈʏsliː]; "Mühsli" gives the long ü.
  Müsli: 'Mühsli',
  // #92: "sp" and "st" inside a compound come out as [sp], [st]; the parts begin with [ʃp], [ʃt].
  Nachspeise: 'Nachschpeise',
  Kunststoff: 'Kunstschtoff',
  // #92: [bˈʊx] with a short u; the hyphen keeps the long u of "Buch".
  Buchhandlung: 'Buch-handlung',
  Sparbuch: 'Spar-buch',

  // #99: "jobben" is said with the German j, [jˈɔbən]; "dsch" gives the English sound.
  jobben: 'dschobben',
  jobbt: 'dschobbt',
  // #99: the letters of "ec" are read as one syllable, [ˈeːk]; spelt out they are "E-Zeh".
  'ec-Karte': 'E-Zeh-Karte',
  // #99: "Chip" alone is [tʃˈɪp], but inside "Chipkarte" the voice says [çˈɪp].
  Chipkarte: 'Tschipkarte',
  // #99: "steuer" after "Mehrwert" comes out as [st]; the hyphen gives [ʃt].
  Mehrwertsteuer: 'Mehrwert-steuer',
  // #99: the stress falls on the wrong syllable: "Konsum" as [kɔnzˈʊm] with a short u, "Rabatt"
  // as [rˈɑbat], "Asyl" as [ˈɑzyːl], "Reporter" as [rˈeːpɔɾtɜ], "Profi" as [proːfˈiː]; a hyphen
  // gives the right syllable its stress.
  Konsum: 'Konsuhm',
  Rabatt: 'Ra-batt',
  Asyl: 'A-syl',
  Reporter: 'Re-porter',
  Reporterin: 'Re-porterin',
  Profi: 'Proh-fi',
  // #99: "Azubi" alone comes out as [ˈatsuːbˌiː], heard as "A zu B"; the h gives [atsˈuːbiː].
  Azubi: 'Azuhbi',

  // #94: stressed on the first syllable, [ˈzeːməstɐ]; the hyphen stresses "mes" as German does.
  Semester: 'Se-mester',
  // #94: stressed on the first syllable, [ˈzeːminaːɐ]; the hyphen stresses "nar".
  Seminar: 'Semi-nar',
  // #94: read as German, [ˈrɛçɐçə]; this spelling gives the French "sch" and the stress on "scher".
  Recherche: 'Re-scherrsche',
  // #94: "fss" is read as "fs" + "ch", [bəˈrʊfsçuːlə]; the hyphen keeps "schule" whole.
  Berufsschule: 'Berufs-schule',

  // #97: read letter by letter in the German way, [hˈoːmeːˌɔfiːkə]; the hyphen gives [hˈoːmˈɔfɪs].
  Homeoffice: 'Hohm-offis',
  // #96: stressed on "gend", [nɪɾɡˈɛndvoː]; this spelling gives [ˈnɪɾɡəndvˌoː].
  nirgendwo: 'nirgendwoh',
  // #96: stressed on "hin" only; this spelling gives [hˌɪntɜhˈeːɾ].
  hinterher: 'hinterheer',
  // #96: stressed on the first "so"; the hyphens stress the last one, [zoːviːzˈoː].
  sowieso: 'so-wie-so',
  // #96: stressed on the first syllable; the hyphen stresses "mal" too, as German does.
  minimal: 'mini-mal',
  maximal: 'maxi-mal',

  // #104: English loanwords read letter by letter in the German way: "live" as [liːvə], "Jazz"
  // as [jats], "Castingshow" as [kastɪŋshoːf], "Chat" as [tʃat], "googeln" as [ɡoːɡəln], "mailen"
  // as [maɪlən], "checken" as [çɛkən], "Hit" with a long i, "Puzzle" as [pʊtslə]; the spellings
  // give the sounds German speakers use ("mehlen" is [meːlən]). "Spot" comes out as [ʃpoːt];
  // "Spott" gives [ʃpɔt]. Whisper hears "Dschäss" as "Tschüss" in both voices, although its
  // phonemes are the right [dʒɛs]; no other spelling tried did better.
  live: 'leif',
  Jazz: 'Dschäss',
  Spot: 'Spott',
  Castingshow: 'Kasting-Schoh',
  Chat: 'Tschätt',
  googeln: 'guhgeln',
  gegoogelt: 'geguhgelt',
  mailen: 'mehlen',
  checken: 'tschecken',
  checke: 'tschecke',
  Hit: 'Hitt',
  Puzzle: 'Passel',
  Smartphone: 'Smart-fohn',
  // #104: said [treːnɜ] and heard as "Triner"; "Träner" gives the German [trɛːnɐ].
  Trainer: 'Träner',
  // #104: stressed on the first syllable: "Mobilbox" as [ˈmoːbɪlbɔks], "Reportage" as
  // [ˈreːpɔɾtɑːɡə] with a hard g, "Annonce" as [ˈanɒns] ("Annongse" keeps the first stress
  // but gives the [ŋz] and the final e, heard as "Annonce" in both voices), "Broschüre" as [ˈbrɔʃyːrə],
  // "Profisportler" as [proːfˈɪspɔɾtlɜ], "Kassette" as [ˈkasɛtə], "Kapitel" as [ˈkɑpiːtəl],
  // "Rekord" as [ˈreːkɔɾt], "faulenzen" as [faʊlˈɛntsən]; a hyphen or a respelling gives the
  // right syllable its stress. "stilistisch" starts with [st] and "faxen" has a long a.
  Mobilbox: 'Mobil-box',
  Reportage: 'Repor-tahsche',
  Annonce: 'Annongse',
  Broschüre: 'Bro-schüre',
  Broschüren: 'Bro-schüren',
  Profisportler: 'Proh-fi-Sportler',
  Kassette: 'Kass-ette',
  Kapitel: 'Ka-pittel',
  Rekord: 'Re-kort',
  faulenzen: 'faulentzen',
  stilistisch: 'stihlistisch',
  faxen: 'fakßen',

  // #101: English loanwords the voice reads as German, a wrong stress, "Geh" and "Fuß" read short.
  Mountainbike: 'Maunten-beik',
  Steward: 'Stiu-ard',
  Stewardess: 'Stiuar-dess',
  Camp: 'Kämp',
  campen: 'kämpen',
  gecampt: 'gekämpt',
  Souvenir: 'Suwe-nier',
  Giraffe: 'Gi-raffe',
  Pinguin: 'Pinggu-ien',
  Pinguine: 'Pinggu-iene',
  Distanz: 'Diss-tanz',
  Gehsteig: 'Geh-steig',
  Einbahnstraße: 'Einbahn-straße',
  Fußgänger: 'Fuhs-gänger',
  Fußgängerzone: 'Fuhs-gängerzone',
  // #110: "EU" is read as the diphthong of "Euro", [ˈɔø]; two letters with a space are spelt out,
  // [ˈeː ˈuː] (with a hyphen Kerstin ran them together, heard as "EO").
  EU: 'E U',
  // #110: stressed on the first syllable, [ˈʊkraɪnɜ]; this spelling stresses "i", [ˈʊkrɑːˈiːnɜ].
  Ukrainer: 'Ukra-ihner',

  // #107: stressed on the last syllable, [fɛɾɡəblˈɪç]; this spelling gives [fɛɾɾɡˈeːplɪç].
  vergeblich: 'verrgeeplich',
  // #111: read as [ɐbskˈɪdspɑːti], "ab-skids"; the hyphen gives [ˈapʃˌiːtspˈɑːti].
  Abschiedsparty: 'Abschieds-Party',

  // #117: inside a compound the voice drops the h of "Handwerker" ([kˈʊnstandvɜkɜ...]), reads
  // "Gemüse" with a long e ([ɡəmˈyːzeː...]) and "Kakao" with a wrong stress; the hyphens give
  // [kˈʊnsthˈantvˌɛɾkɜ...], [ɡəmˈyːzə...] and [kˈɑkaʊbˈoːnən]. "Hygiene" comes out as
  // [hyːɡˈiːənə], "Kartons" as [kˈaɾtoːns], "Papageien" as [pˈɑpaɡˌaɪən]; the spellings give
  // [hˈyːɡiːˈeːnə], [kˈɑːɾtˈɔŋs] and [pˈɑpɑːɡˈaɪən].
  Kunsthandwerkermarkt: 'Kunst-Handwerkermarkt',
  Gemüsesuppe: 'Gemüse-suppe',
  Gemüsegerichte: 'Gemüse-gerichte',
  Kakaobohnen: 'Kakau-bohnen',
  Hygiene: 'Hügi-ehne',
  Kartons: 'Kar-tongs',
  Papageien: 'Papa-geien',
  // #122: "Ranger" read as German [ˈraŋɜ], this gives [ˈreːntʃɜ]; "Rallye" as [ˈraliːə], this gives [ˈraliː];
  // "Mathe" in the compound as [ˈmatɛ], "Gemeinde" as [ɡəˈmaɪndeː]; "Kraniche" with a short a.
  Ranger: 'Rehndscher',
  Rallye: 'Ralli',
  Matheprüfung: 'Mathe-Prüfung',
  Gemeindehaus: 'Gemeinde-Haus',
  Kraniche: 'Krahniche',
  // #121: "Job" and "Team" read in the German way, [jˈɔbmɛsə], [tˈeːam]; the spellings give [dʒɔb],
  // [tiːm]. "Grippefälle" has a long e, [ɡrˈɪpeːfɛlə], and "Zerrung" and "Patin" a wrong stress
  // or a short a ([tsɛɾrˈʊŋ], [pˈɑtɪn]). In three compounds the voice joins the parts wrongly
  // ("Versichertenkarte" as [tˌɛn], "Mitarbeiterausweis" as [tˌeːraʊs], "Erdgeschoss" stressed
  // on "ge"); the hyphen keeps them apart.
  Jobmesse: 'Dschobmesse',
  Teambesprechung: 'Tiehmbesprechung',
  Teamleitern: 'Tiehmleitern',
  Grippefälle: 'Grippe-fälle',
  Versichertenkarte: 'Versicherten-karte',
  Mitarbeiterausweis: 'Mitarbeiter-ausweis',
  Arbeitsagentur: 'Arbeits-agentur',
  Erdgeschoss: 'Erd-geschoss',
  Zerrung: 'Zärrung',
  Patin: 'Pahtin',
  // The sweep before ready (#39; heard in #103, #105, #107, #97, #100).
  // #103: "größte" is said with a short ö, [ɡrˈœstə]; the h gives the long [ɡrˈøːstə].
  größte: 'gröhßte',
  größten: 'gröhßten',
  größter: 'gröhßter',
  größtes: 'gröhßtes',
  zweitgrößte: 'zweitgröhßte',
  // #105: "Kurs" is said with a long u, [kˈuːɾs], and a compound stresses it ("Deutschkurs" as
  // [dɔøtʃkˈuːɾs]); "Kurrs" gives [kˈʊɐs] and the stress on the first part. "Kurse" is right.
  Kurs: 'Kurrs',
  Deutschkurs: 'Deutschkurrs',
  Englischkurs: 'Englischkurrs',
  Computerkurs: 'Computerkurrs',
  Kochkurs: 'Kochkurrs',
  Spanischkurs: 'Spanischkurrs',
  Tanzkurs: 'Tanzkurrs',
  // #105: "Intensivkurrs" stresses "In"; the hyphen gives [ˌɪntɛnzˈiːfkˈʊɐs].
  Intensivkurs: 'Intensiv-kurrs',
  // #107: the voice never stresses zu-, "Zufall" as [tsuːfˈal]; the apostrophe stresses it,
  // [tsˈuːfal], as a hyphen does not (it stresses both parts). "stimmen" after it starts with [st],
  // so it is written "schtimmen". "zufrieden" is right as it is: its stress is on "frie".
  Zufall: "Zu'fall",
  Zufälle: "Zu'fälle",
  zufällig: "zu'fällig",
  zustimmen: "zu'schtimmen",
  Zustimmung: "Zu'schtimmung",
  Zukunft: "Zu'kunft",
  zukünftig: "zu'künftig",
  zukünftige: "zu'künftige",
  zukünftigen: "zu'künftigen",
  zukünftiger: "zu'künftiger",
  // #92: "Zu'taten" keeps the stress on "ta"; "tahten" gives [tsˈuːtɑːtən].
  Zutaten: "Zu'tahten",
  // #107: stressed on "wi", [vˈiːdɜʃprˌɛçən]; "wieder" is unstressed, as in "wiederholen".
  widersprechen: 'wiedersprechen',
  widerspricht: 'wiederspricht',
  widersprochen: 'wiedersprochen',
  // #107: stressed on "Kri", [krˈiːtiːk]; the French ending gives [kriːtˈiːk].
  Kritik: 'Kritique',
  // #97: stressed on "Ho" with a schwa, [hˈoːtəl]; "Hotell" gives [hoːtˈɛl].
  Hotel: 'Hotell',
  Hotels: 'Hotells',
  // #100: said with the German j, [jˈɔɡən], as "jobben" was.
  joggen: 'dschoggen',
  joggt: 'dschoggt',
  gejoggt: 'gedschoggt',
  // #100: said with a long e, [ˈandeːrɜzˌaɪts]; the hyphen gives [ˈandərɜzˈaɪts].
  andererseits: 'anderer-seits',
  // #124: "statt" and "stadt" after the first part come out as [st], [vˈɛɾkstat], [ˈɪnənstˌat];
  // "scht" gives [ʃt]. "Kostüme" is [kˈɔʃtyːm] as "Kostüm" was; the hyphen gives [kˈɔstˈyːmə].
  // "Hobbys" has an ü, [hˈɔbyːs]; "Hobbis" gives [hˈɔbɪs]. "möglichst" is [mˈœɡlɪkst]; this
  // spelling gives [mˈøːklɪçst].
  Werkstatt: 'Werkschtatt',
  Innenstadt: 'Innenschtadt',
  Kostüme: 'Koss-tüme',
  Hobbys: 'Hobbis',
  möglichst: 'möhklichßt',
  // Not here, as no spelling helps (#92, #90, tried again in the sweep): Aprikose, Marmelade,
  // Limonade, Karotte, Terrasse, Reklame and Katastrophe keep the stress on the first syllable
  // with doubled letters, an h, accents or an apostrophe at any place; a hyphen stresses both parts.
  // #120: "Westend" read as [vˈɛstənt], "Westen-t"; the hyphen gives [vˈɛstˈɛnt]. "Toaster" read
  // with two vowels, [tˈoːastɜ]; "Tohster" gives [tˈoːstɜ]. "Kapitän" stressed on the first
  // syllable only, [kˈɑpiːtˌɛːn]; the hyphen stresses "tän", [kˈapiːtˈɛːn].
  Westend: 'West-end',
  Toaster: 'Tohster',
  Kapitän: 'Kappi-tän',
  // #124: "st" and "sp" inside a compound without "sch" ([rˈɪŋstrˌɑːsə], [ʃtˈatspaɾkˌasə]),
  // "Vereinsheim" as [fɛɾˈaɪnʃˌaɪm], "Fußballverein" with a short u and [fˌeːraɪn]; the hyphen
  // gives [rˈɪŋʃtrˈɑːsə], [ʃtˈatʃpˈaɾkasə], [fɛɾˈaɪnshˈaɪm] and [fˈuːsbalfɛɾˈaɪn].
  Ringstraße: 'Ring-straße',
  Stadtsparkasse: 'Stadt-sparkasse',
  Vereinsheim: 'Vereins-heim',
  Fußballverein: 'Fuhsball-verein',

  // #123: English loanwords read as German: "Hotline" as [hɔtlˈiːnə], "Streaming" as [ʃtrˈeːamɪŋ];
  // the spellings give [hˈɔtlaɪn] and [ʃtrˈiːmɪŋ]. The "-erinnen" of "Mitarbeiterinnen" is read
  // [eːrɪnən]; the double r gives [ɜrɪnən]. Whisper hears all three right in Kerstin's voice.
  Hotline: 'Hottlein',
  Streamingdienst: 'Striemingdienst',
  Mitarbeiterinnen: 'Mitarbeiterrinnen',
}

/** The table of each voice engine. */
export const RESPELLINGS: Readonly<Record<VoiceEngine, Readonly<Record<string, string>>>> = {
  azure: AZURE_RESPELLINGS,
  piper: PIPER_RESPELLINGS,
}
