/**
 * Velden van het partnerformulier: labels, uitleg (ⓘ), keuzes en de controle bij "Versturen" / "Ingevuld".
 * Eén plek voor partnerformulier én "Samen invullen" (beheerpagina). Geen Apps Script-services; getest in Node
 * (test/velden.test.js). Gebruikt Validatie.js en Postcodes.js.
 *
 * Volgorde = die van het TB-formulier; extra velden (rechtsvorm vóór de bedrijfsnaam, overige onderaan).
 * Niet in het formulier: startdatum en fee (Dimitri, controlestap), customer-facing e-mail (Dimitri, aanmaken),
 * vaste waarden van het TB-formulier. Bezorging is altijd "Eigen bezorging".
 */

var UITLEG = {
  bedrijfsnaam: 'De naam zoals die bij de KvK staat ingeschreven, inclusief de rechtsvorm. Bijvoorbeeld ' +
    '"Pizzeria Roma Lelystad B.V." of "J. Jansen h.o.d.n. Snackbar De Hoek".',
  zaak_naam: 'De naam die je klanten kennen en die op de gevel staat, bijvoorbeeld "Snackbar De Hoek". Die kan ' +
    'anders zijn dan de officiële bedrijfsnaam.',
  eigenaar_voornaam: 'Bij een B.V.: de bestuurder zoals die bij de KvK staat. Bij een eenmanszaak of vof: de eigenaar of ' +
    'een van de vennoten. Vul voor- en achternaam in.',
  email_facturen: 'Hier sturen Thuisbezorgd en wij facturen en afrekeningen naartoe, bijvoorbeeld het adres van je ' +
    'boekhouder of administratie.',
  email_communicatie: 'Hier sturen we vragen, updates en praktische informatie naartoe. Kies een adres dat je zelf ' +
    'dagelijks leest. Mag hetzelfde zijn als het factuuradres.',
  kvk: 'Het nummer van 8 cijfers van je inschrijving bij de Kamer van Koophandel. Je vindt het op je KvK-uittreksel, ' +
    'of zoek je bedrijf op kvk.nl.',
  btw_id: 'Je btw-identificatienummer, in de vorm NL123456789B01. Het staat op je facturen en in brieven van de ' +
    'Belastingdienst (of in Mijn Belastingdienst Zakelijk). Heb je een eenmanszaak, gebruik dan het btw-id en niet ' +
    'het omzetbelastingnummer.',
  // {min_van}/{min_tot}: minimale openingstijd uit Instellingen (uitlegTekst).
  tijden: 'Per dag kun je twee tijdvakken invullen, bijvoorbeeld een middagblok (11:30-14:00) en een avondblok ' +
    '(17:00-21:30). Laat een dag leeg als je dan gesloten bent. Volgens de overeenkomst ben je op vrijdag, zaterdag, ' +
    'zondag en minimaal 2 andere dagen in ieder geval van {min_van} tot {min_tot} open.',
  postcodes_gewenst: 'De postcodes (4 cijfers) waar je wilt bezorgen. Reeksen mogen, bijvoorbeeld "1091-1099". ' +
    'Virtualbite beoordeelt je wens en bevestigt het definitieve gebied; dat wordt je exclusieve gebied in de ' +
    'overeenkomst.'
};
UITLEG.afhaaltijden = UITLEG.tijden;
UITLEG.bezorgtijden = UITLEG.tijden;

/**
 * Minimale openingstijd volgens de overeenkomst (vrijdag, zaterdag, zondag + 2 andere dagen). Instelbaar in de tab
 * Instellingen (min_open_van, min_open_tot). Server: openingsMinimumUitInstellingen_ (Partners.js); pagina's: de
 * waarde die de server meestuurt (zetOpeningsMinimum). Zonder instelling: 17:00-21:00.
 */
var OPENINGS_MINIMUM_STANDAARD = '17:00-21:00';
var openingsMinimum_ = '';

function zetOpeningsMinimum(tijdvak) {
  openingsMinimum_ = normaliseerTijdvak(tijdvak) || '';
  return openingsMinimum();
}

/** "17:00-21:00" */
function openingsMinimum() {
  if (!openingsMinimum_ && typeof openingsMinimumUitInstellingen_ === 'function') {
    try { openingsMinimum_ = openingsMinimumUitInstellingen_() || ''; } catch (e) { openingsMinimum_ = ''; }
  }
  return openingsMinimum_ || OPENINGS_MINIMUM_STANDAARD;
}

/** "17:00-21:00" → "van 17:00 tot 21:00" */
function minimumTekst(minimum) {
  return 'van ' + (minimum || openingsMinimum()).replace('-', ' tot ');
}

/** Uitleg (ⓘ) met de actuele minimale openingstijd ingevuld. */
function uitlegTekst(veld) {
  var m = openingsMinimum().split('-');
  return String(UITLEG[veld] || '').replace('{min_van}', m[0]).replace('{min_tot}', m[1]);
}
var VERPLICHTE_DAGEN = ['vr', 'za', 'zo'];
var MIN_OPEN_DAGEN = 5;

var KEUZES = {
  rechtsvorm: [['eenmanszaak', 'Eenmanszaak'], ['vof', 'Vof'], ['bv', 'B.V.'], ['anders', 'Anders']],
  ja_nee: [['ja', 'Ja'], ['nee', 'Nee']],
  shakes: [['ja', 'Ja, ik wil de gratis proef'], ['later', 'Ik beslis later'], ['nee', 'Nee, zet de shakes uit voor mijn locatie']]
};


/**
 * Formuliervelden per stap, in de volgorde van het TB-formulier.
 * soort: tekst | naam (hoofdletter per woord) | cijfers | email | telefoon | kvk | btw | iban | bsn | postcode | huisnummer | keuze | vinkje | tijden |
 *        postcoderegels (max. 5 regels, elk één postcode of reeks; opgeslagen als tekst met een regel per postcode).
 * verplicht: true/false of een functie (g) => boolean. toon: functie (g) => boolean (verborgen = niet bewaren,
 * behalve het locatieadres: dat wordt dan een kopie van het vestigingsadres).
 * kop: tussenkop vóór dit veld. rij: velden met dezelfde rij-naam staan naast elkaar. voorbeeld: grijze tekst.
 */
var FORMULIER_STAPPEN = [
  { titel: 'Bedrijfsgegevens', velden: [
    { veld: 'rechtsvorm', label: 'Rechtsvorm', soort: 'keuze', keuzes: 'rechtsvorm', verplicht: true },
    { veld: 'bedrijfsnaam', label: 'Officiële bedrijfsnaam', soort: 'naam', verplicht: true, voorbeeld: 'Bijv. Pizzeria Roma B.V.' },
    // Eigenaar / bestuurder in twee velden (21-10-2026); eigenaar_naam (overeenkomst, tekenpagina) = voornaam + achternaam.
    { veld: 'eigenaar_voornaam', label: 'Voornaam eigenaar / bestuurder', soort: 'naam', persoon: true, verplicht: true,
      voorbeeld: 'Bijv. Jan' },
    { veld: 'eigenaar_achternaam', label: 'Achternaam eigenaar / bestuurder', soort: 'naam', persoon: true, achternaam: true,
      verplicht: true, voorbeeld: 'Bijv. Jansen' },
    // Telefoon zaak, contactpersoon (+ mobiel) en het volledige vestigingsadres niet meer gevraagd (17-10-2026): ze stonden
    // alleen op blad 1 van het TB-formulier. De overeenkomst noemt alleen de vestigingsplaats.
    { veld: 'vestiging_plaats', label: 'Vestigingsplaats (zoals bij de KvK)', soort: 'tekst', verplicht: true, voorbeeld: 'Bijv. Lelystad' },
    { veld: 'email_facturen', label: 'E-mail voor facturen', soort: 'email', verplicht: true, voorbeeld: 'Bijv. administratie@pizzeriaroma.nl' },
    { veld: 'email_communicatie', label: 'E-mail voor communicatie', soort: 'email', verplicht: true, voorbeeld: 'Bijv. info@pizzeriaroma.nl' },
    { veld: 'kvk', label: 'KvK-nummer', soort: 'kvk', verplicht: true, voorbeeld: 'Bijv. 12345678' },
    { veld: 'btw_id', label: 'BTW-nummer', soort: 'btw', verplicht: true, voorbeeld: 'Bijv. NL123456789B01' },
    // Uitbetaling van de weekafrekening (besluit 17-11-2026): naar Shopify (bestelportaal) en in de overeenkomst.
    { veld: 'iban', label: 'IBAN', soort: 'iban', verplicht: true, voorbeeld: 'Bijv. NL91 ABNA 0417 1643 00', kop: 'Uitbetaling' },
    { veld: 'iban_houder', label: 'Naam rekeninghouder (zoals op de bankpas)', soort: 'tekst', verplicht: true,
      voorbeeld: 'Bijv. Pizzeria Roma B.V.' }
    // Restaurant-ID, BSN, EU-vestiging en PEP niet meer gevraagd (17-10-2026): blad 1 van het TB-formulier is Virtualbite.
  ] },
  { titel: 'Locatie', velden: [
    { veld: 'zaak_naam', label: 'Naam van de zaak', soort: 'naam', verplicht: true, voorbeeld: 'Bijv. Pizzeria Roma' },
    { veld: 'locatie_postcode', label: 'Postcode', soort: 'postcode', voorbeeld: 'Bijv. 1234 AB', kop: 'Locatieadres (waar de keuken is)',
      rij: 'locatie-nr', verplicht: true },
    { veld: 'locatie_huisnummer', label: 'Huisnummer', soort: 'huisnummer', voorbeeld: 'Bijv. 12', rij: 'locatie-nr', verplicht: true },
    { veld: 'locatie_toevoeging', label: 'Toevoeging', soort: 'tekst', voorbeeld: 'Bijv. a', rij: 'locatie-nr', verplicht: false },
    { veld: 'locatie_straat', label: 'Straat', soort: 'tekst', voorbeeld: 'Wordt automatisch ingevuld', verplicht: true },
    { veld: 'locatie_plaats', label: 'Plaats', soort: 'tekst', voorbeeld: 'Wordt automatisch ingevuld', verplicht: true },
    { veld: 'locatie_telefoon', label: 'Telefoonnummer locatie', soort: 'telefoon', verplicht: true, voorbeeld: 'Bijv. 0201234567' },
    { veld: 'locatie_contactpersoon', label: 'Contactpersoon locatie', soort: 'naam', persoon: true, verplicht: true, voorbeeld: 'Bijv. Jan Jansen' },
    { veld: 'locatie_mobiel', label: 'Mobiel contactpersoon locatie', soort: 'telefoon', verplicht: true, voorbeeld: 'Bijv. 0612345678' }
  ] },
  { titel: 'Overzicht en services', velden: [
    // Koppeling: geen vraag meer (besluit 17-11-2026); op het TB-formulier altijd Terminal (TbVelden.js).
    { veld: 'afhalen', label: 'Kunnen klanten afhalen?', soort: 'keuze', keuzes: 'ja_nee', verplicht: true }
  ] },
  { titel: 'Bezorggebied', velden: [
    { veld: 'postcodes_gewenst', label: 'Postcodes', soort: 'postcoderegels', verplicht: true, voorbeeld: 'Bijv. 8231-8245' }
  ] },
  { titel: 'Tijden', velden: [
    { veld: 'bezorgtijden', label: 'Bezorgtijden', soort: 'tijden', verplicht: true },
    { veld: 'afhaaltijden', label: 'Afhaaltijden', soort: 'tijden',
      verplicht: function (g) { return g.afhalen === 'ja'; }, toon: function (g) { return g.afhalen === 'ja'; } }
  ] },
  // Andere virtuele merken vult alleen Virtualbite in (controlescherm; externe_merken_ja/externe_merken in PartnerRegels.js).
  { titel: 'Overig', velden: [
    { veld: 'opmerkingen', label: 'Opmerkingen', soort: 'tekst', verplicht: false }
  ] },
  // Thick shakes (F'real, 21-10-2026): eigen laatste stap vóór het overzicht. Uitleg en getallen: Shakes.js (inhoud).
  // Standaard Ja (wordt bij het tonen opgeslagen). Niet verplicht: partners die al verder waren, lopen niet vast; de
  // partnerpagina stuurt ze wel eerst naar deze stap zolang er niets is gekozen.
  { titel: 'Thick shakes', velden: [
    { veld: 'shakes', label: 'Shakes op jouw locatie', soort: 'keuze', keuzes: 'shakes', verplicht: false, standaard: 'ja', onderElkaar: true,
      kop: 'Op het menu: thick shakes', inhoud: 'shakesStapHtml', naKeuze: 'shakesDownloadHtml',
      beheerLabel: 'Shakes', beheerTekst: 'shakesTekst' }
  ] }
];

var DAGEN = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
var DAG_NAAM = { ma: 'maandag', di: 'dinsdag', wo: 'woensdag', do: 'donderdag', vr: 'vrijdag', za: 'zaterdag', zo: 'zondag' };

function alleFormulierVelden() {
  return [].concat.apply([], FORMULIER_STAPPEN.map(function (s) { return s.velden; }));
}

// ---------- "Bestaande partner": al live, tekent alleen nog de overeenkomst ----------
function isBestaand(p) {
  return !!p && p.route === 'bestaand';
}

/** Hoort er een TB-formulier bij? Niet bij een bestaande partner en niet bij "Alleen contract" (fase 4g). */
function tbHoortErbij(p) {
  return !isBestaand(p) && p.route !== 'contract';
}

/** Gegevens in de controlestap van een bestaande partner (zelfde opbouw als FORMULIER_STAPPEN). */
function bestaandStappen() {
  var kies = function (namen) { return namen.map(function (n) { return alleFormulierVelden().filter(function (d) { return d.veld === n; })[0]; }); };
  var bedrijf = kies(['bedrijfsnaam', 'eigenaar_voornaam', 'eigenaar_achternaam', 'vestiging_plaats', 'kvk']);
  bedrijf.splice(3, 0, { veld: 'eigenaar_functie', label: 'Functie', soort: 'tekst', verplicht: true, voorbeeld: 'Bijv. Eigenaar' });
  return [
    { titel: 'Bedrijfsgegevens', velden: bedrijf },
    { titel: 'Locatie', velden: kies(['zaak_naam', 'locatie_postcode', 'locatie_huisnummer', 'locatie_toevoeging', 'locatie_straat',
      'locatie_plaats', 'locatie_telefoon']) },
    // Alleen voor "Rekening uitbetaling" in de overeenkomst; Dimitri vult ze in, de partner krijgt er geen veld voor.
    { titel: 'Uitbetaling (optioneel)', velden: kies(['iban', 'iban_houder']).map(function (d) { return Object.assign({}, d, { verplicht: false, kop: '' }); }) }
  ];
}

/** IBAN en rekeninghouder bij een bestaande partner: allebei leeg mag ("Bekend bij Virtualbite"), anders allebei en geldig. */
function bestaandBankFouten(p) {
  var iban = String(p.iban || '').trim();
  var houder = String(p.iban_houder || '').trim();
  var uit = {};
  if (iban && ibanFout(iban)) uit.iban = ibanFout(iban);
  else if (houder && !iban) uit.iban = 'Vul ook de IBAN in, of laat beide leeg.';
  if (iban && !houder) uit.iban_houder = 'Vul ook de rekeninghouder in, of laat beide leeg.';
  return uit;
}

/** Controle van de gegevens van een bestaande partner: {veld: melding}. Alleen wat de stukken nodig hebben is verplicht. */
function valideerBestaand(p) {
  var fouten = valideerPartnerFormulier(p).fouten;
  var nodig = [].concat.apply([], bestaandStappen().map(function (s) { return s.velden.map(function (d) { return d.veld; }); }));
  nodig.splice(nodig.indexOf('locatie_telefoon'), 1); // wel tonen, niet verplicht
  delete fouten.iban;
  delete fouten.iban_houder; // eigen regels: bestaandBankFouten
  Object.keys(fouten).forEach(function (v) {
    var leeg = !String(p[v] == null ? '' : p[v]).trim();
    if (nodig.indexOf(v) === -1 && (leeg || ['bezorgtijden', 'afhaaltijden', 'postcodes_gewenst'].indexOf(v) !== -1)) delete fouten[v];
  });
  if (!String(p.eigenaar_functie || '').trim()) fouten.eigenaar_functie = 'Vul de functie in.';
  Object.assign(fouten, bestaandBankFouten(p));
  return fouten;
}

/** Is dit veld zichtbaar bij deze gegevens? */
function veldZichtbaar(d, g) {
  return typeof d.toon !== 'function' || d.toon(g);
}

/** Locatieadres zoals het geldt: alleen met het vinkje "hetzelfde" aan het vestigingsadres. */
/** Locatieadres. locatie_zelfde = 'ja' alleen nog bij oudere partners (toen kon "hetzelfde als vestigingsadres"). */
function locatieAdres(p) {
  var pre = p.locatie_zelfde === 'ja' ? 'vestiging_' : 'locatie_';
  return {
    postcode: p[pre + 'postcode'] || '', huisnummer: p[pre + 'huisnummer'] || '', toevoeging: p[pre + 'toevoeging'] || '',
    straat: p[pre + 'straat'] || '', plaats: p[pre + 'plaats'] || ''
  };
}

/** Tijden (object of JSON) opschonen. Geeft {waarde: {ma: [v1, v2], ...}, fout: '', open: ['vr', …]}. */
function controleerTijden_(invoer) {
  var t = leesTijden(invoer);
  var uit = {};
  var fout = '';
  var open = [];
  DAGEN.forEach(function (d) {
    uit[d] = [0, 1].map(function (i) {
      var n = normaliseerTijdvak((t[d] || [])[i]);
      if (n === null) fout = 'Controleer de tijden op ' + DAG_NAAM[d] + ': kies een begintijd en een andere eindtijd.';
      return n || '';
    });
    if (uit[d][0] || uit[d][1]) open.push(d);
  });
  return { waarde: uit, fout: fout, leeg: !open.length, open: open };
}

/** Dagen (open) die het minimum niet dekken, bijv. ['ma', 'di']. */
function dagenOnderMinimum(tijden, minimum) {
  var t = controleerTijden_(tijden);
  return t.open.filter(function (d) { return !dektMinimum(t.waarde[d], minimum || openingsMinimum()); });
}

/** Regels voor de bezorgtijden: vrijdag, zaterdag en zondag + minimaal 2 andere dagen. '' als het klopt. */
function bezorgdagenFout(open) {
  var mist = VERPLICHTE_DAGEN.filter(function (d) { return open.indexOf(d) === -1; });
  if (mist.length) return 'Vul ook ' + mist.map(function (d) { return DAG_NAAM[d]; }).join(', ') + ' in. Vrijdag, zaterdag ' +
    'en zondag zijn verplicht, plus minimaal 2 andere dagen.';
  if (open.length < MIN_OPEN_DAGEN) return 'Vul minimaal ' + MIN_OPEN_DAGEN + ' dagen in: vrijdag, zaterdag, zondag en ' +
    'minimaal 2 andere dagen.';
  return '';
}

/**
 * Waarom een dag het minimum niet dekt: "je opent om 17:30", "je sluit om 20:00", "je bent tussen 19:00 en 19:30
 * dicht" (of een combinatie). Tijden over middernacht tellen door (17:00-01:00 dekt tot 21:00).
 */
function minimumReden(vakken, minimum) {
  var min = normaliseerTijdvak(minimum || openingsMinimum());
  var tijd = function (m) { m = ((m % 1440) + 1440) % 1440; return tweeCijfersTijd_(Math.floor(m / 60)) + ':' + tweeCijfersTijd_(m % 60); };
  var mv = min.split('-').map(minutenVan_);
  if (mv[1] <= mv[0]) mv[1] += 1440;
  var stukken = (vakken || []).map(normaliseerTijdvak).filter(Boolean).map(function (v) {
    var t = v.split('-').map(minutenVan_);
    if (t[1] <= t[0]) t[1] += 1440;
    return t;
  }).sort(function (a, b) { return a[0] - b[0]; });
  var samen = []; // aaneengesloten blokken
  stukken.forEach(function (s) {
    var laatste = samen[samen.length - 1];
    if (laatste && s[0] <= laatste[1]) laatste[1] = Math.max(laatste[1], s[1]); else samen.push(s.slice());
  });
  var binnen = samen.filter(function (s) { return s[1] > mv[0] && s[0] < mv[1]; });
  if (!binnen.length) return 'je bent tussen ' + tijd(mv[0]) + ' en ' + tijd(mv[1]) + ' dicht';
  var delen = [];
  if (binnen[0][0] > mv[0]) delen.push('je opent om ' + tijd(binnen[0][0]));
  for (var i = 0; i < binnen.length - 1; i++) {
    delen.push('je bent tussen ' + tijd(binnen[i][1]) + ' en ' + tijd(binnen[i + 1][0]) + ' dicht');
  }
  var eind = binnen[binnen.length - 1][1];
  if (eind < mv[1]) delen.push('je sluit om ' + tijd(eind));
  return delen.length < 2 ? delen.join('') : delen.slice(0, -1).join(', ') + ' en ' + delen[delen.length - 1].replace(/^je /, '');
}

function tweeCijfersTijd_(n) { return (n < 10 ? '0' : '') + n; }

/**
 * Waarschuwing als open dagen het minimum niet dekken, per dag concreet: "Maandag: je opent om 17:30. Volgens de
 * overeenkomst ben je minimaal open van 17:00 tot 21:00." '' als alles klopt.
 */
function minimumWaarschuwing(tijden, minimum) {
  var m = minimum || openingsMinimum();
  var t = controleerTijden_(tijden);
  var onder = dagenOnderMinimum(t.waarde, m);
  if (!onder.length) return '';
  return onder.map(function (d) {
    var naam = DAG_NAAM[d].charAt(0).toUpperCase() + DAG_NAAM[d].slice(1);
    return naam + ': ' + minimumReden(t.waarde[d], m) + '.';
  }).join(' ') + ' Volgens de overeenkomst ben je minimaal open ' + minimumTekst(m) + '.';
}

/** Controle van één ingevuld (niet leeg) veld. Geeft {waarde, fout}. Gedeeld met de pagina (direct bij typen). */
function controleerVeld(d, tekst) {
  var w = tekst;
  var n = function (f, melding) { w = f(tekst); return w ? '' : melding; };
  var fout = '';
  if (d.soort === 'email') fout = n(normaliseerEmail, 'Vul een geldig e-mailadres in.');
  if (d.soort === 'telefoon') fout = n(normaliseerTelefoon, 'Vul een geldig Nederlands telefoonnummer in, bijv. 0612345678.');
  if (d.soort === 'postcode') fout = n(normaliseerPostcode, 'Vul een postcode in als 1234 AB.');
  if (d.soort === 'huisnummer') fout = n(normaliseerHuisnummer, 'Vul alleen het huisnummer in (cijfers).');
  if (d.soort === 'cijfers') fout = n(normaliseerCijfers, 'Alleen cijfers.');
  if (d.soort === 'kvk') fout = n(normaliseerKvk, 'Een KvK-nummer heeft 8 cijfers.');
  if (d.soort === 'btw') { fout = normaliseerBtwId(tekst) ? '' : 'Vul het btw-id in als NL123456789B01.'; w = schoonBtwId(tekst); }
  if (d.soort === 'iban') { fout = ibanFout(tekst); w = fout ? ibanCompact(tekst) : normaliseerIban(tekst); }
  if (d.soort === 'naam') w = hoofdletters(tekst, d.persoon, d.achternaam);
  if (d.soort === 'bsn') fout = n(normaliseerBsn, 'Dit BSN klopt niet. Controleer de 9 cijfers.');
  if (d.soort === 'keuze' && !KEUZES[d.keuzes].some(function (k) { return k[0] === tekst; })) fout = 'Maak een keuze.';
  if (d.soort === 'vinkje' && ['ja', 'nee'].indexOf(tekst) === -1) fout = 'Ongeldige keuze.';
  if (d.soort === 'postcoderegels') {
    var r = controleerPostcodeRegels(tekst);
    fout = r.fout;
    w = r.waarde;
  }
  return { waarde: fout && d.soort !== 'btw' ? tekst : w, fout: fout }; // btw: ook half ingevuld al opgeschoond
}

/**
 * Controle bij "Versturen" (partner) en "Ingevuld" (samen). g: ingevulde waarden (veld → tekst).
 * Geeft {ok, waarde: opgeschoonde waarden, fouten: {veld: melding}, waarschuwingen: {veld: melding}}.
 */
function valideerPartnerFormulier(g) {
  var fouten = {};
  var waarschuwingen = {};
  var w = {};
  alleFormulierVelden().forEach(function (d) {
    var ruw = g[d.veld];
    var tekst = typeof ruw === 'string' && d.soort !== 'postcoderegels' ? ruw.replace(/\s+/g, ' ').trim() :
      typeof ruw === 'string' ? ruw.trim() : ruw;
    var nodig = typeof d.verplicht === 'function' ? d.verplicht(g) : d.verplicht;
    if (!veldZichtbaar(d, g)) { // bijv. BSN zonder eenmanszaak: niet bewaren
      w[d.veld] = '';
      return;
    }
    var leeg = tekst == null || tekst === '';
    var waarde = tekst;
    var fout = '';

    if (d.soort === 'tijden') {
      var t = controleerTijden_(ruw);
      waarde = JSON.stringify(t.waarde);
      fout = t.fout;
      leeg = t.leeg;
      if (!fout && !leeg && d.veld === 'bezorgtijden') {
        fout = bezorgdagenFout(t.open);
        var melding = minimumWaarschuwing(t.waarde);
        if (melding) waarschuwingen.bezorgtijden = melding;
      }
    } else if (!leeg) {
      var v = controleerVeld(d, tekst);
      waarde = v.waarde;
      fout = v.fout;
    }
    if (!fout && nodig && leeg) fout = d.soort === 'keuze' ? 'Maak een keuze.' : 'Vul dit veld in.';
    if (fout) fouten[d.veld] = fout;
    w[d.veld] = waarde == null ? '' : waarde;
  });
  w.locatie_zelfde = 'nee'; // het locatieadres wordt altijd zelf ingevuld (sinds 17-10-2026)
  w.eigenaar_naam = eigenaarNaam(w); // overeenkomst en tekenpagina
  // Voornaam als voorletter ("M." of "M"): waarschuwing (niet blokkerend); de naam komt in de overeenkomst.
  if (!fouten.eigenaar_voornaam && w.eigenaar_voornaam && !/^[^.]{2,}$/.test(String(w.eigenaar_voornaam).trim())) {
    waarschuwingen.eigenaar_voornaam = 'Dit lijkt een voorletter. Vul bij voorkeur de volledige voornaam in, bijv. "Mohammed"; ' +
      'de naam komt in de overeenkomst en staat vooraf ingevuld op de tekenpagina.';
  }
  return { ok: !Object.keys(fouten).length, waarde: w, fouten: fouten, waarschuwingen: waarschuwingen };
}

var NAAM_RUIS = ['bv', 'b.v', 'vof', 'v.o.f', 'hodn', 'h.o.d.n', 'holding', 'beheer', 'en', 'de', 'het', 'van', 'der', 'den',
  'ter', 'ten', 'te', 'cv', 'nv', 'vennootschap', 'eenmanszaak', 'mevrouw', 'heer', 'dhr', 'mw', 'mevr', 'of', 'tnv'];

/**
 * Controlestap (alleen een let-op): wijkt de naam van de rekeninghouder duidelijk af van de rechtspersoon? Duidelijk =
 * geen enkel betekenisvol woord (3+ letters) gemeen met de officiële bedrijfsnaam, de naam van de zaak of de eigenaar.
 */
function rekeninghouderWaarschuwing(p) {
  var woorden = function (t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9.]+/)
      .map(function (w) { return w.replace(/\.$/, ''); })
      .filter(function (w) { return w.replace(/\./g, '').length >= 3 && NAAM_RUIS.indexOf(w) === -1; })
      .map(function (w) { return w.replace(/\./g, ''); });
  };
  var houder = woorden(p.iban_houder);
  if (!houder.length) return '';
  var bekend = woorden([p.bedrijfsnaam, p.zaak_naam, eigenaarNaam(p)].join(' '));
  if (houder.some(function (w) { return bekend.indexOf(w) !== -1; })) return '';
  return 'lijkt niet op de rechtspersoon (' + String(p.bedrijfsnaam || '').trim() + '). Klopt de rekening?';
}

/** "Jan" + "van der Berg" → "Jan van der Berg" (overeenkomst, tekenpagina). Zonder losse velden: het oude veld. */
function eigenaarNaam(p) {
  var n = [p.eigenaar_voornaam, p.eigenaar_achternaam].map(function (x) { return String(x || '').trim(); }).filter(Boolean).join(' ');
  return n || String(p.eigenaar_naam || '').trim();
}

/** Oude partners: "Mohammed Said" → voornaam "Mohammed", achternaam "Said" (eerste woord, rest). */
function splitsNaam(naam) {
  var w = String(naam || '').trim().split(/\s+/).filter(Boolean);
  return { voornaam: w[0] || '', achternaam: w.slice(1).join(' ') };
}

/** Lijkt een naam op voor- én achternaam? "Mohammed Said" ja; "M.said", "M. Said" of alleen "Said" niet. */
function lijktVolledigeNaam(naam) {
  var w = String(naam || '').trim().split(/\s+/).filter(Boolean);
  if (w.length < 2) return false;
  return /^[^.]{2,}$/.test(w[0]) && w[w.length - 1].replace(/[^A-Za-zÀ-ÿ]/g, '').length >= 2;
}

// ---------- "Aanpassing vragen" (controlestap): welke velden de partner moet aanpassen ----------
var LOCATIE_ADRES_DELEN = ['locatie_postcode', 'locatie_huisnummer', 'locatie_toevoeging', 'locatie_straat', 'locatie_plaats'];

/** Wat Dimitri kan aanvinken, in de volgorde van het formulier: [{veld, label, stap}]. Het locatieadres als één keuze. */
function aanpasbareVelden() {
  var uit = [];
  FORMULIER_STAPPEN.forEach(function (st) {
    st.velden.forEach(function (d) {
      if (LOCATIE_ADRES_DELEN.indexOf(d.veld) > 0) return;
      uit.push({ veld: d.veld, label: d.veld === 'locatie_postcode' ? 'Locatieadres' : d.label, stap: st.titel });
    });
  });
  return uit;
}

/** Labels van aangevinkte velden (onbekende vallen weg). */
function aanpassingLabels(velden) {
  var alle = aanpasbareVelden();
  return (velden || []).map(function (v) {
    var x = alle.filter(function (a) { return a.veld === v; })[0];
    return x ? x.label : '';
  }).filter(Boolean);
}

/** Aangevinkte velden plus de losse delen van het locatieadres (om ze op de partnerpagina te markeren). */
function aanpassingVeldenUitgebreid(velden) {
  var uit = [];
  (velden || []).forEach(function (v) { (v === 'locatie_postcode' ? LOCATIE_ADRES_DELEN : [v]).forEach(function (x) { uit.push(x); }); });
  return uit;
}

/** Welke (aanvinkbare) velden zijn veranderd t.o.v. de momentopname `voor`? Labels, in formuliervolgorde. */
function gewijzigdeVelden(voor, na) {
  var anders = function (v) { return String(voor[v] == null ? '' : voor[v]) !== String(na[v] == null ? '' : na[v]); };
  return aanpasbareVelden().filter(function (a) {
    return (a.veld === 'locatie_postcode' ? LOCATIE_ADRES_DELEN : [a.veld]).some(anders);
  }).map(function (a) { return a.label; });
}

/** Andere virtuele merken voor de overeenkomst: de ingevulde merken, of "GEEN". */
function externeMerkenTekst(p) {
  return p.externe_merken_ja === 'ja' && String(p.externe_merken || '').trim() ? String(p.externe_merken).trim() : 'GEEN';
}

var MAX_POSTCODEREGELS = 5;

/** Regels uit de opgeslagen tekst (of een lijst); lege regels tellen niet. */
function postcodeRegels(waarde) {
  var lijst = Array.isArray(waarde) ? waarde : String(waarde == null ? '' : waarde).split(/\r?\n/);
  return lijst.map(function (r) { return String(r == null ? '' : r).trim(); }).filter(Boolean);
}

/**
 * Postcoderegels van de partner: max. 5, elk één postcode of reeks ("8231-8245"), geen dubbele postcodes.
 * Geeft {waarde: opgeschoonde regels met \n, fout: '' | melding, regelFouten: {index: melding}}.
 */
function controleerPostcodeRegels(waarde) {
  var regels = postcodeRegels(waarde);
  var uit = [];
  var regelFouten = {};
  var waar = {};
  regels.forEach(function (regel, i) {
    var pc = leesPostcodes(regel);
    var reeksen = naarReeksen(pc.postcodes);
    if (pc.fouten.length) regelFouten[i] = 'Deze postcode begrijpen we niet: ' + pc.fouten.join(', ') + '. Gebruik 4 cijfers, bijv. 8231-8245.';
    else if (reeksen.length !== 1) regelFouten[i] = 'Eén postcode of één reeks per regel, bijv. 8231-8245.';
    pc.postcodes.forEach(function (p) {
      if (waar[p] !== undefined && waar[p] !== i && !regelFouten[i]) {
        regelFouten[i] = 'Postcode ' + p + ' staat ook in regel ' + (waar[p] + 1) + '.';
      }
      waar[p] = i;
    });
    uit.push(regelFouten[i] || reeksen.length !== 1 ? regel : reeksen[0]);
  });
  var fout = Object.keys(regelFouten).map(function (i) { return 'Regel ' + (Number(i) + 1) + ': ' + regelFouten[i]; }).join(' ');
  if (regels.length > MAX_POSTCODEREGELS) fout = (fout ? fout + ' ' : '') + 'Maximaal ' + MAX_POSTCODEREGELS + ' regels.';
  return { waarde: uit.join('\n'), fout: fout, regelFouten: regelFouten };
}
