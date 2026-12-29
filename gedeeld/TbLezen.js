/**
 * "TB-formulier uploaden" (Bestaande partner toevoegen, beheer): invulvelden van een eerder ingevuld TB-registratie-
 * formulier lezen en omzetten naar onze velden. Gebeurt in de browser van Dimitri (pdf-lib wordt meegegeven); de PDF gaat
 * nergens heen en wordt niet bewaard. Getest in Node (test/tblezen.test.js). Gebruikt Validatie.js en Velden.js.
 */

var TB_LEES_VELDEN = ['location_business_name', 'location_street_house', 'location_postal_city', 'location_phone',
  'location_contact_person', 'signatory_name'];

/**
 * Waarden van TB_LEES_VELDEN: {veldnaam: tekst} (alleen ingevulde). {} bij een scan of platgeslagen PDF; een fout als het
 * geen leesbare PDF is. Het formulier bevat elk veld twee keer (zie koppelWidgetsAanVelden in TbPdf.js) en een viewer vult
 * soms alleen de kopie op de pagina: daarom zowel de formulierlijst als de pagina's.
 */
function leesTbVelden(PDFLib, bytes) {
  return PDFLib.PDFDocument.load(bytes, { updateMetadata: false }).then(function (doc) {
    var N = function (s) { return PDFLib.PDFName.of(s); };
    var uit = {};
    var neem = function (d) {
      var t = d && d.get && doc.context.lookup(d.get(N('T')));
      var v = d && d.get && doc.context.lookup(d.get(N('V')));
      if (!t || !v || !t.decodeText || !v.decodeText) return;
      var naam = t.decodeText();
      var waarde = v.decodeText().replace(/\s+/g, ' ').trim();
      if (waarde && TB_LEES_VELDEN.indexOf(naam) !== -1 && !uit[naam]) uit[naam] = waarde;
    };
    doc.getPages().forEach(function (pagina) { // wat je op de pagina ziet, gaat voor
      var annots = pagina.node.Annots();
      for (var i = 0; annots && i < annots.size(); i++) neem(doc.context.lookup(annots.get(i)));
    });
    doc.getForm().getFields().forEach(function (f) { neem(f.acroField.dict); });
    return uit;
  });
}

/** "Bolderweg 40 G" → {straat, huisnummer, toevoeging}; zonder nummer alles in straat. */
function splitsAdres(tekst) {
  var s = String(tekst || '').replace(/\s+/g, ' ').trim().replace(/,$/, '');
  var m = /^(.*\D)\s(\d{1,5})(?:\s*[-\/]?\s*([A-Za-z0-9]{1,6}))?$/.exec(s);
  return m ? { straat: m[1].trim(), huisnummer: m[2], toevoeging: m[3] || '' } : { straat: s, huisnummer: '', toevoeging: '' };
}

/** "8243 RD Lelystad" → {postcode: '8243 RD', plaats: 'Lelystad'}. */
function splitsPostcodePlaats(tekst) {
  var s = String(tekst || '').replace(/\s+/g, ' ').trim();
  var m = /^(\d{4}\s?[A-Za-z]{2})\b[\s,]*(.*)$/.exec(s);
  return m && normaliseerPostcode(m[1]) ? { postcode: normaliseerPostcode(m[1]), plaats: m[2].trim() } : { postcode: '', plaats: s };
}

/**
 * Formulierwaarden → velden van "Bestaande partner toevoegen" (alleen wat bekend is). Contactpersoon = wie tekende
 * (signatory_name), anders de contactpersoon van de locatie; tekende Virtualbite zelf (oudere formulieren), dan ook die.
 */
function bestaandUitTb(w) {
  var uit = {};
  var zet = function (k, v) { if (v) uit[k] = v; };
  zet('zaak_naam', w.location_business_name);
  var a = splitsAdres(w.location_street_house);
  zet('locatie_straat', a.straat); zet('locatie_huisnummer', a.huisnummer); zet('locatie_toevoeging', a.toevoeging);
  var p = splitsPostcodePlaats(w.location_postal_city);
  zet('locatie_postcode', p.postcode); zet('locatie_plaats', p.plaats); zet('stad', p.plaats);
  zet('telefoon', normaliseerTelefoon(w.location_phone) || w.location_phone);
  var tekenaar = /lemonakis|virtualbite/i.test(w.signatory_name || '') ? '' : w.signatory_name;
  var naam = splitsNaam(tekenaar || w.location_contact_person);
  zet('eigenaar_voornaam', naam.voornaam); zet('eigenaar_achternaam', naam.achternaam);
  zet('locatie_contactpersoon', w.location_contact_person);
  return uit;
}
