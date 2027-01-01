import type { Card } from '../logic/deck';

/**
 * Alle Antworten sind echt. `hooks` sind drei Wörter als Rettungsring für die
 * Person, die sich etwas ausdenken muss.
 */
export interface Fact extends Card {
  q: string;
  a: string;
  hooks: [string, string, string];
}

export const FACTS: Fact[] = [
  { d: 1, q: 'Warum darf man in der Schweiz kein einzelnes Meerschweinchen halten?', a: 'Meerschweinchen gelten dort per Tierschutzverordnung als gesellige Tiere, also mindestens zu zweit. Stirbt eins, kann man bei einer Züchterin ein Leih-Meerschweinchen holen.', hooks: ['Käse', 'Armee', 'Mietrecht'] },
  { d: 1, q: 'Warum kacken Wombats Würfel?', a: 'Ihre Darmwand ist an manchen Stellen steif, an anderen dehnbar. Das formt Ecken. Für die Forschung dazu gab es 2019 einen Ig-Nobelpreis. Vermutlich rollen Würfel auf Steinen einfach nicht weg.', hooks: ['Bauklötze', 'Kälte', 'Nestbau'] },
  { d: 1, q: 'Warum wurde Fanta in Deutschland erfunden?', a: '1940 kam kein Cola-Konzentrat mehr ins Land. Der deutsche Coca-Cola-Chef ließ aus Resten eine neue Limo mischen: Molke und Apfeltrester.', hooks: ['Oktoberfest', 'Kinderarzt', 'Orangenschmuggel'] },
  { d: 1, q: 'Warum ist die Schweizer Armee 2007 in Liechtenstein einmarschiert?', a: 'Aus Versehen. Rund 170 Soldaten hatten sich nachts bei einer Übung verlaufen. In Liechtenstein hatte es niemand bemerkt.', hooks: ['Kuhherde', 'Steuern', 'Skilift'] },
  { d: 1, q: 'Warum ist ein Pinguin im Zoo von Edinburgh norwegischer Generalmajor?', a: 'Die norwegische Königsgarde hat Nils Olav in den Siebzigern adoptiert und befördert ihn bei ihren Besuchen. Zum Ritter geschlagen wurde er 2008 auch.', hooks: ['Seenot', 'Wette', 'Königin'] },
  { d: 1, q: 'Warum essen viele Japaner an Weihnachten Hähnchen von KFC?', a: 'Reine Werbung: 1974 startete die Kampagne „Kentucky zu Weihnachten“. Der Erfinder gab später zu, dabei ein bisschen geflunkert zu haben.', hooks: ['Kaiser', 'Ofen', 'Truthahnverbot'] },
  { d: 1, q: 'Warum unterschrieben die Astronauten von Apollo 11 ein Zollformular?', a: 'Bei der Rückkehr stand darauf als Fracht „Mondgestein und Mondstaub“, Abflugort: Mond. Ob das Pflicht war oder ein Scherz, darüber wird bis heute gestritten.', hooks: ['Souvenirs', 'Hawaii', 'Quarantäne'] },
  { d: 1, q: 'Warum hat McDonald’s Brokkoli mit Kaugummigeschmack entwickelt?', a: 'Kinder sollten mehr Gemüse essen. 2014 hat der damalige Chef davon erzählt. Die Testkinder waren vom Geschmack verwirrt, verkauft wurde er nie.', hooks: ['Zahnärzte', 'Verpackung', 'Clown'] },
  { d: 1, q: 'Warum haben 1518 in Straßburg Leute wochenlang getanzt?', a: 'Ganz geklärt ist es nicht. Am ehesten eine Massenhysterie nach Hungerjahren. Diskutiert wird auch ein giftiger Pilz im Getreide.', hooks: ['Hochzeit', 'Flöte', 'Steuererlass'] },
  { d: 1, q: 'Warum bekam der Olympiasieger im Marathon 1904 Rattengift?', a: 'Als Doping. Seine Betreuer gaben ihm Strychnin. Der Erste im Ziel war vorher disqualifiziert worden: Er war ein Stück Auto gefahren.', hooks: ['Hund', 'Wasserflasche', 'Verwechslung'] },
  { d: 1, q: 'Warum galt in Talkeetna in Alaska ein Kater als Bürgermeister?', a: 'Stubbs war rund 20 Jahre lang Ehrenbürgermeister. Ein echtes Bürgermeisteramt gibt es in dem Ort gar nicht. Sein Büro war ein Laden.', hooks: ['Wahlbetrug', 'Mäuse', 'Testament'] },
  { d: 1, q: 'Warum hat die australische Armee 1932 gegen Vögel verloren?', a: 'Rund 20.000 Emus fraßen die Ernte. Soldaten rückten mit Maschinengewehren aus, trafen kaum welche und zogen wieder ab.', hooks: ['Tarnung', 'Eier', 'Funkstörung'] },
  { d: 1, q: 'Warum ist das Nationaltier von Schottland ein Einhorn?', a: 'Es steht seit dem Mittelalter im Wappen der Könige. Einhörner galten als stolz und unbezähmbar, das fand man passend.', hooks: ['Übersetzungsfehler', 'Narwal', 'Prinzessin'] },
  { d: 1, q: 'Warum knacken Finger?', a: 'Beim Ziehen sinkt der Druck in der Gelenkflüssigkeit, und es entsteht schlagartig eine Gasblase. Arthrose kriegt man davon nach heutigem Stand nicht.', hooks: ['Sehne', 'Kalk', 'Klavierspieler'] },
  { d: 1, q: 'Warum sind Bananen ein ganz kleines bisschen radioaktiv?', a: 'Sie enthalten viel Kalium, und ein winziger Teil davon ist das radioaktive Kalium-40. Gefährlich ist das nicht, du strahlst selbst auch.', hooks: ['Lastwagen', 'Sonne', 'Dünger'] },
  { d: 1, q: 'Warum ist Honig praktisch unbegrenzt haltbar?', a: 'Er enthält kaum Wasser und ist ziemlich sauer. Dazu entsteht durch ein Enzym der Bienen eine Spur Wasserstoffperoxid. Da wächst nichts.', hooks: ['Wachs', 'Spucke', 'Pharao'] },
  { d: 1, q: 'Warum haben Menschen ein Kinn?', a: 'Weiß niemand sicher. Nicht mal Neandertaler hatten eins. Es gibt ein halbes Dutzend Theorien und keine gewinnt.', hooks: ['Kauen', 'Bart', 'Boxkampf'] },
  { d: 1, q: 'Warum starben 1919 in Boston 21 Menschen in einer Flutwelle aus Sirup?', a: 'Ein riesiger Tank mit Melasse war schlecht gebaut und platzte. Die Welle war mehrere Meter hoch und schneller, als man rennen kann.', hooks: ['Zuckerfabrik', 'Hochzeit', 'Hitzewelle'] },
  { d: 1, q: 'Warum ist eine Banane eine Beere, eine Erdbeere aber nicht?', a: 'Botanisch ist eine Beere eine Frucht aus einem einzigen Fruchtknoten mit Samen innen. Bei der Erdbeere sitzen die echten Früchte außen: die kleinen Nüsschen.', hooks: ['Zollgesetz', 'Mönche', 'Schale'] },
  { d: 1, q: 'Warum riecht es nach Sommerregen so gut?', a: 'Bakterien im Boden bilden Geosmin, und die Tropfen schleudern es in die Luft. Menschen riechen davon schon allerkleinste Mengen.', hooks: ['Asphalt', 'Ozonloch', 'Regenwurm'] },
  { d: 1, q: 'Warum ist der Eiffelturm im Sommer größer als im Winter?', a: 'Eisen dehnt sich bei Wärme aus. Je nach Temperatur macht das bis zu rund 15 Zentimeter.', hooks: ['Touristen', 'Seine', 'Lackschicht'] },
  { d: 1, q: 'Warum haben Kraken drei Herzen?', a: 'Zwei pumpen Blut durch die Kiemen, eins durch den Rest. Beim Schwimmen setzt das Hauptherz aus, deshalb kriechen sie lieber.', hooks: ['Liebeskummer', 'Tinte', 'Ersatzteil'] },
  { d: 1, q: 'Warum haben Kühe beste Freundinnen?', a: 'Steht eine Kuh neben ihrer Lieblingskuh, schlägt ihr Herz messbar ruhiger. Das hat eine britische Forscherin nachgewiesen.', hooks: ['Glocke', 'Melkmaschine', 'Schwester'] },
  { d: 2, q: 'Warum hat sich ein Dorf in Österreich 2021 umbenannt?', a: 'Es hieß Fucking. Touristen klauten ständig die Ortsschilder und machten davor Fotos. Jetzt heißt es Fugging.', hooks: ['Erbschaft', 'Skistar', 'Postleitzahl'] },
  { d: 2, q: 'Warum wollten Testpersonen einer Herzstudie ihre Pillen nicht zurückgeben?', a: 'Das Mittel half dem Herzen kaum, hatte aber eine Nebenwirkung. Heute kennt man es als Viagra.', hooks: ['Geschmack', 'Farbe', 'Haarwuchs'] },
  { d: 2, q: 'Warum wurde Ketchup in den 1830ern als Medizin verkauft?', a: 'Ein Arzt in Ohio hielt Tomaten für ein Heilmittel, unter anderem gegen Durchfall. Kurz darauf gab es Tomatenpillen.', hooks: ['Blutspende', 'Matrosen', 'Kopfläuse'] },
  { d: 3, q: 'Warum haben Erpel einen Penis wie ein Korkenzieher?', a: 'Wettrüsten: Die Vagina der Enten dreht sich in die andere Richtung, damit sie unerwünschte Erpel besser abwehren können.', hooks: ['Strömung', 'Federn', 'Winterschlaf'] },
  { d: 3, q: 'Warum hat der Ameisenigel einen Penis mit vier Köpfen?', a: 'Er benutzt immer nur zwei davon und wechselt ab. So kommt er schneller wieder zum Zug.', hooks: ['Stacheln', 'Ameisen', 'Notfall'] },
  { d: 3, q: 'Warum gibt es bei Bonobos so wenig Streit?', a: 'Sie bauen Spannungen mit Sex ab. Vor dem Essen, nach dem Zanken, quer durch die Gruppe.', hooks: ['Bananen', 'Großmutter', 'Gesang'] },
  { d: 3, q: 'Warum haben Kängurus drei Vaginen?', a: 'Zwei sind für die Spermien, durch die mittlere kommt das Junge zur Welt. So kann ein Weibchen fast dauernd schwanger sein.', hooks: ['Springen', 'Beutel', 'Zwillinge'] },
];
