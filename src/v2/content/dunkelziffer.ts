import type { Card } from '../logic/deck';

/** Steht immer hinter „Wie viele von uns …". */
export interface Secret extends Card {
  t: string;
}

export const SECRETS: Secret[] = [
  { d: 1, t: 'haben heute schon eine Nachricht gelesen und so getan, als hätten sie sie nicht gesehen?' },
  { d: 1, t: 'haben schon mal „Bin gleich da“ geschrieben und lagen noch im Bett?' },
  { d: 1, t: 'haben schon mal ein Geschenk weiterverschenkt und dann Panik gekriegt?' },
  { d: 1, t: 'geben sich unter der Dusche selbst Interviews?' },
  { d: 1, t: 'brauchen bei 7 mal 8 länger als drei Sekunden?' },
  { d: 1, t: 'haben schon mal zurückgewinkt, obwohl sie gar nicht gemeint waren?' },
  { d: 1, t: 'riechen an Klamotten vom Boden und ziehen sie dann an?' },
  { d: 1, t: 'haben schon mal so getan, als wäre das Mikro kaputt?' },
  { d: 1, t: 'nicken gerade regelmäßig, obwohl sie jemanden akustisch nicht verstehen?' },
  { d: 1, t: 'haben schon mal Essen vom Boden gegessen, während jemand zugeschaut hat?' },
  { d: 1, t: 'wissen von jemandem hier im Raum den Nachnamen nicht?' },

  { d: 2, t: 'haben bei anderen Leuten schon mal in den Badezimmerschrank geguckt?' },
  { d: 2, t: 'haben einen Screenshot schon mal an genau die Person geschickt, um die es ging?' },
  { d: 2, t: 'haben sich schon mal krankgemeldet und waren kerngesund?' },
  { d: 2, t: 'haben schon mal gelogen, um nicht zu einer Party von jemandem hier zu müssen?' },
  { d: 2, t: 'gucken auf Gruppenfotos zuerst nur auf sich selbst?' },
  { d: 2, t: 'haben im letzten Monat ein altes Profil von einem Ex oder einer Ex angeschaut?' },
  { d: 2, t: 'haben schon mal Essen geklaut, auf dem ein Name stand?' },
  { d: 2, t: 'haben schon mal über einen Witz gelacht, den sie furchtbar fanden, weil er vom Chef kam?' },
  { d: 2, t: 'haben gerade weniger als 200 Euro auf dem Konto?' },
  { d: 2, t: 'haben schon mal jemanden auf der Straße gesehen und die Seite gewechselt?' },

  { d: 3, t: 'waren schon mal in jemanden aus diesem Raum verknallt?' },
  { d: 3, t: 'haben ein Geheimnis von jemandem aus dieser Runde weitererzählt?' },
  { d: 3, t: 'haben schon mal heimlich in ein fremdes Handy geguckt?' },
  { d: 3, t: 'haben sich aus einer Beziehung schon mal einfach rausgeschwiegen?' },
  { d: 3, t: 'haben über jemanden hier etwas gesagt, das sie der Person nie ins Gesicht sagen würden?' },
  { d: 3, t: 'würden morgen kündigen, wenn heute 10.000 Euro auf dem Konto wären?' },
  { d: 3, t: 'tun gerade glücklicher, als sie sind?' },
  { d: 3, t: 'haben die beste Freundin oder den besten Freund belogen, weil die Wahrheit wehgetan hätte?' },
  { d: 3, t: 'haben im letzten halben Jahr geweint und es niemandem erzählt?' },
  { d: 3, t: 'sind auf jemanden in diesem Raum neidisch?' },
  { d: 3, t: 'haben schon mal etwas geklaut, das mehr als 20 Euro wert war?' },

  { d: 4, t: 'hatten schon mal was mit jemandem, dessen Namen sie nicht mehr wissen?' },
  { d: 4, t: 'haben beim Sex schon mal an jemand anderen gedacht?' },
  { d: 4, t: 'haben schon mal ein Nacktbild verschickt?' },
  { d: 4, t: 'haben schon mal einen Orgasmus vorgetäuscht?' },
  { d: 4, t: 'würden mit jemandem aus diesem Raum schlafen, wenn es nie rauskäme?' },
  { d: 4, t: 'hatten schon mal Sex an einem Ort, an dem man sie hätte erwischen müssen?' },
  { d: 4, t: 'waren schon mal die Affäre?' },
  { d: 4, t: 'haben eine Fantasie, die sie hier auf keinen Fall laut sagen würden?' },
  { d: 4, t: 'haben schon mal mit dem Ex geschlafen, obwohl längst Schluss war?' },
];
