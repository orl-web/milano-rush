// Le 27 capitali dell'Unione Europea: solo il centro (un quadrato di 7 × 7 km attorno a un punto simbolo),
// così stanno tutte nello spazio gratuito del sito. Usato sia dal gioco (config.js, globe.js) sia dagli script di importazione (tools/cities.mjs).
// Ogni gara: [nome, descrizione, [lat, lon] partenza, [lat, lon] arrivo]; tutte dentro il quadrato.
export const CAPITAL_HALF = 3500; // metri dal punto simbolo al bordo del quadrato

export const CAPITALS = {
  vienna: { name: 'Vienna', flag: '🇦🇹', country: 'at', origin: [48.2085, 16.3731], races: [
    ['Hofburg → Prater', 'Dal palazzo imperiale alla ruota panoramica', [48.2066, 16.3655], [48.2165, 16.3954]],
    ['Karlskirche → Rathaus', 'Lungo il Ring fino al municipio', [48.1982, 16.3718], [48.2108, 16.3573]],
    ['Belvedere → Votivkirche', 'Attraverso tutto il centro', [48.1915, 16.3809], [48.2155, 16.3595]]] },
  bruxelles: { name: 'Bruxelles', flag: '🇧🇪', country: 'be', origin: [50.8467, 4.3525], races: [
    ['Gare du Nord → Cinquantenaire', 'Dalla stazione all\'arco del parco', [50.8605, 4.3613], [50.8394, 4.3916]],
    ['Manneken Pis → Koekelberg', 'Dalla statuina alla grande basilica', [50.8450, 4.3500], [50.8664, 4.3173]],
    ['Palais de Justice → Flagey', 'Giù dalla collina fino agli stagni di Ixelles', [50.8361, 4.3527], [50.8275, 4.3720]]] },
  sofia: { name: 'Sofia', flag: '🇧🇬', country: 'bg', origin: [42.6963, 23.3329], races: [
    ['NDK → Aleksandr Nevskij', 'Dal Palazzo della Cultura alla cattedrale', [42.6845, 23.3190], [42.6957, 23.3328]],
    ['Stazione → Borisova Gradina', 'Da nord fino al grande parco', [42.7120, 23.3210], [42.6830, 23.3420]],
    ['Ženski Pazar → Stadio Levski', 'Dal mercato allo stadio nazionale', [42.7010, 23.3180], [42.6880, 23.3380]]] },
  zagabria: { name: 'Zagabria', flag: '🇭🇷', country: 'hr', origin: [45.8130, 15.9775], races: [
    ['San Marco → Maksimir', 'Dalla città alta al parco', [45.8160, 15.9734], [45.8197, 16.0060]],
    ['Cvjetni trg → Bundek', 'Attraverso la Sava fino al lago', [45.8115, 15.9727], [45.7860, 15.9900]],
    ['Tkalčićeva → Stazione', 'Dalla via dei locali alla stazione centrale', [45.8155, 15.9770], [45.8045, 15.9785]]] },
  nicosia: { name: 'Nicosia', flag: '🇨🇾', country: 'cy', origin: [35.1700, 33.3600], races: [
    ['Museo di Cipro → Palazzo Presidenziale', 'Fuori dalle mura veneziane', [35.1720, 33.3550], [35.1640, 33.3480]],
    ['Porta di Famagosta → Parco Acropolis', 'Dalle mura verso sud', [35.1730, 33.3700], [35.1540, 33.3630]],
    ['Palazzo Arcivescovile → Giardini', 'Giro della città vecchia', [35.1730, 33.3660], [35.1700, 33.3530]]] },
  praga: { name: 'Praga', flag: '🇨🇿', country: 'cz', origin: [50.0875, 14.4213], races: [
    ['Ponte Carlo → Piazza Venceslao', 'Dalla Moldava al museo nazionale', [50.0865, 14.4114], [50.0790, 14.4305]],
    ['Castello → Vyšehrad', 'Da un castello all\'altro lungo il fiume', [50.0913, 14.4005], [50.0645, 14.4180]],
    ['Stazione → Letná', 'Dalla stazione al parco sulla collina', [50.0830, 14.4350], [50.0960, 14.4200]]] },
  copenaghen: { name: 'Copenaghen', flag: '🇩🇰', country: 'dk', origin: [55.6761, 12.5683], races: [
    ['Nyhavn → Sirenetta', 'Dal canale colorato alla statua', [55.6798, 12.5907], [55.6931, 12.5993]],
    ['Tivoli → Christiania', 'Dal luna park alla città libera', [55.6737, 12.5681], [55.6731, 12.5990]],
    ['Amalienborg → Frederiksberg', 'Dalla reggia ai giardini', [55.6840, 12.5930], [55.6735, 12.5270]]] },
  tallinn: { name: 'Tallinn', flag: '🇪🇪', country: 'ee', origin: [59.4372, 24.7454], races: [
    ['Toompea → Kadriorg', 'Dal castello al palazzo sul mare', [59.4355, 24.7390], [59.4386, 24.7909]],
    ['Balti jaam → Viru', 'Dalla stazione alle porte della città vecchia', [59.4400, 24.7370], [59.4360, 24.7550]],
    ['Porto → Piazza della Libertà', 'Dai traghetti al centro', [59.4450, 24.7620], [59.4335, 24.7445]]] },
  helsinki: { name: 'Helsinki', flag: '🇫🇮', country: 'fi', origin: [60.1695, 24.9525], races: [
    ['Stadio Olimpico → Kauppatori', 'Dallo stadio al mercato sul porto', [60.1870, 24.9270], [60.1675, 24.9530]],
    ['Temppeliaukio → Uspenski', 'Dalla chiesa nella roccia alla cattedrale', [60.1730, 24.9250], [60.1685, 24.9608]],
    ['Kaivopuisto → Kamppi', 'Dal parco sul mare al centro', [60.1570, 24.9550], [60.1690, 24.9330]]] },
  parigi: { name: 'Parigi', flag: '🇫🇷', country: 'fr', origin: [48.8656, 2.3212], races: [
    ['Arco di Trionfo → Louvre', 'Giù per gli Champs-Élysées', [48.8738, 2.2957], [48.8606, 2.3376]],
    ['Tour Eiffel → Notre-Dame', 'Lungo la Senna', [48.8584, 2.2945], [48.8534, 2.3501]],
    ['Opéra → Sacré-Cœur', 'Su fino a Montmartre', [48.8720, 2.3316], [48.8860, 2.3430]]] },
  berlino: { name: 'Berlino', flag: '🇩🇪', country: 'de', origin: [52.5170, 13.3889], races: [
    ['Porta di Brandeburgo → Alexanderplatz', 'Unter den Linden fino alla torre della TV', [52.5158, 13.3777], [52.5219, 13.4132]],
    ['Reichstag → Checkpoint Charlie', 'Dal parlamento al vecchio confine', [52.5179, 13.3761], [52.5075, 13.3904]],
    ['Colonna della Vittoria → Isola dei Musei', 'Attraverso il Tiergarten', [52.5142, 13.3501], [52.5169, 13.4019]]] },
  atene: { name: 'Atene', flag: '🇬🇷', country: 'gr', origin: [37.9755, 23.7348], races: [
    ['Acropoli → Stadio Panatenaico', 'Dal Partenone allo stadio di marmo', [37.9706, 23.7257], [37.9699, 23.7396]],
    ['Omonia → Licabetto', 'Su per Kolonaki', [37.9842, 23.7281], [37.9800, 23.7430]],
    ['Ceramico → Megaron', 'Tutto il centro da ovest a est', [37.9780, 23.7180], [37.9760, 23.7530]]] },
  budapest: { name: 'Budapest', flag: '🇭🇺', country: 'hu', origin: [47.4963, 19.0505], races: [
    ['Parlamento → Piazza degli Eroi', 'Lungo il viale Andrássy', [47.5072, 19.0452], [47.5150, 19.0778]],
    ['Castello di Buda → Terme Gellért', 'Sulla riva di Buda', [47.4961, 19.0396], [47.4838, 19.0515]],
    ['Bastione dei Pescatori → Keleti', 'Oltre il Danubio fino alla stazione', [47.5021, 19.0345], [47.5003, 19.0838]]] },
  dublino: { name: 'Dublino', flag: '🇮🇪', country: 'ie', origin: [53.3473, -6.2591], races: [
    ['Trinity College → Guinness Storehouse', 'Lungo il Liffey', [53.3438, -6.2546], [53.3419, -6.2867]],
    ['Castello → Croke Park', 'Dal castello allo stadio', [53.3429, -6.2674], [53.3607, -6.2511]],
    ['St Stephen\'s Green → Phoenix Park', 'Dal parco in centro al grande parco', [53.3382, -6.2591], [53.3500, -6.2950]]] },
  roma: { name: 'Roma', flag: '🇮🇹', country: 'it', origin: [41.8960, 12.4823], races: [
    ['Colosseo → San Pietro', 'Dall\'anfiteatro alla basilica', [41.8893, 12.4918], [41.9031, 12.4539]],
    ['Fontana di Trevi → Circo Massimo', 'Tra i vicoli fino al Palatino', [41.9009, 12.4833], [41.8861, 12.4851]],
    ['Piazza del Popolo → Termini', 'Dal Tridente alla stazione', [41.9107, 12.4763], [41.9010, 12.5010]]] },
  riga: { name: 'Riga', flag: '🇱🇻', country: 'lv', origin: [56.9514, 24.1133], races: [
    ['Casa delle Teste Nere → Mercato Centrale', 'Dalla città vecchia agli hangar del mercato', [56.9474, 24.1065], [56.9440, 24.1150]],
    ['Duomo → Art Nouveau', 'Fino alle facciate liberty', [56.9490, 24.1040], [56.9590, 24.1090]],
    ['Castello → Biblioteca Nazionale', 'Oltre la Daugava', [56.9510, 24.1000], [56.9460, 24.0880]]] },
  vilnius: { name: 'Vilnius', flag: '🇱🇹', country: 'lt', origin: [54.6858, 25.2877], races: [
    ['Porta dell\'Aurora → Torre di Gediminas', 'Tutta la città vecchia', [54.6740, 25.2894], [54.6867, 25.2895]],
    ['Stazione → Ponte Bianco', 'Fino alla Neris', [54.6705, 25.2840], [54.6900, 25.2750]],
    ['Užupis → Piazza Lukiškės', 'Dalla repubblica degli artisti al centro', [54.6800, 25.2970], [54.6900, 25.2700]]] },
  lussemburgo: { name: 'Lussemburgo', flag: '🇱🇺', country: 'lu', origin: [49.6116, 6.1300], races: [
    ['Palazzo Granducale → Kirchberg', 'Oltre il ponte rosso', [49.6108, 6.1320], [49.6195, 6.1440]],
    ['Stazione → Casematte del Bock', 'Dalla stazione alle fortezze', [49.6000, 6.1340], [49.6115, 6.1380]],
    ['Ponte Adolfo → Glacis', 'Sopra la valle della Pétrusse', [49.6100, 6.1260], [49.6190, 6.1220]]] },
  lavalletta: { name: 'La Valletta', flag: '🇲🇹', country: 'mt', origin: [35.8989, 14.5146], races: [
    ['Porta della Città → Forte Sant\'Elmo', 'Tutta la città fortificata', [35.8963, 14.5110], [35.9020, 14.5190]],
    ['Floriana → Sliema', 'Attorno al porto di Marsamxett', [35.8930, 14.5060], [35.9100, 14.5040]],
    ['Barrakka → Birgu', 'Attorno al Grand Harbour', [35.8945, 14.5125], [35.8880, 14.5220]]] },
  amsterdam: { name: 'Amsterdam', flag: '🇳🇱', country: 'nl', origin: [52.3731, 4.8926], races: [
    ['Centraal → Rijksmuseum', 'Tra i canali', [52.3796, 4.9005], [52.3578, 4.8822]],
    ['Casa di Anna Frank → Vondelpark', 'Dal Prinsengracht al parco', [52.3752, 4.8840], [52.3580, 4.8686]],
    ['Westerpark → Oosterpark', 'Da un parco all\'altro', [52.3870, 4.8760], [52.3600, 4.9200]]] },
  varsavia: { name: 'Varsavia', flag: '🇵🇱', country: 'pl', origin: [52.2318, 21.0060], races: [
    ['Città Vecchia → Łazienki', 'Lungo la Via Reale', [52.2497, 21.0122], [52.2150, 21.0350]],
    ['Castello Reale → Museo dell\'Insurrezione', 'Da est a ovest', [52.2479, 21.0152], [52.2323, 20.9810]],
    ['Centro Copernico → Stazione Centrale', 'Dalla Vistola al Palazzo della Cultura', [52.2419, 21.0287], [52.2289, 21.0030]]] },
  lisbona: { name: 'Lisbona', flag: '🇵🇹', country: 'pt', origin: [38.7139, -9.1394], races: [
    ['Praça do Comércio → Marquês de Pombal', 'Su per l\'Avenida da Liberdade', [38.7078, -9.1365], [38.7253, -9.1500]],
    ['Castello di San Giorgio → Cais do Sodré', 'Giù per l\'Alfama', [38.7139, -9.1335], [38.7060, -9.1440]],
    ['Bairro Alto → Parco Eduardo VII', 'Salite e discese', [38.7130, -9.1450], [38.7300, -9.1550]]] },
  bucarest: { name: 'Bucarest', flag: '🇷🇴', country: 'ro', origin: [44.4355, 26.1025], races: [
    ['Palazzo del Parlamento → Piața Victoriei', 'Dal palazzo gigante a nord', [44.4274, 26.0892], [44.4520, 26.0860]],
    ['Lipscani → Parco Carol', 'Dalla città vecchia a sud', [44.4310, 26.1000], [44.4140, 26.0960]],
    ['Cișmigiu → Alba Iulia', 'Lungo il Boulevard Unirii', [44.4370, 26.0910], [44.4250, 26.1250]]] },
  bratislava: { name: 'Bratislava', flag: '🇸🇰', country: 'sk', origin: [48.1435, 17.1088], races: [
    ['Chiesa Blu → Castello', 'Dalla chiesa azzurra alla collina', [48.1435, 17.1165], [48.1416, 17.1000]],
    ['Stazione → Eurovea', 'Dalla stazione al Danubio', [48.1580, 17.1060], [48.1400, 17.1230]],
    ['Slavín → Aupark', 'Oltre il ponte UFO', [48.1530, 17.0980], [48.1330, 17.1080]]] },
  lubiana: { name: 'Lubiana', flag: '🇸🇮', country: 'si', origin: [46.0514, 14.5061], races: [
    ['Castello → Parco Tivoli', 'Dalla collina al parco', [46.0481, 14.5085], [46.0560, 14.4960]],
    ['Trnovo → BTC', 'Da sud fino alla città dello shopping', [46.0430, 14.5020], [46.0660, 14.5400]],
    ['Metelkova → Rožnik', 'Da est a ovest', [46.0570, 14.5160], [46.0530, 14.4800]]] },
  madrid: { name: 'Madrid', flag: '🇪🇸', country: 'es', origin: [40.4169, -3.7035], races: [
    ['Palazzo Reale → Puerta de Alcalá', 'Dal palazzo al Retiro', [40.4170, -3.7136], [40.4199, -3.6882]],
    ['Cibeles → Tempio di Debod', 'Lungo la Gran Vía', [40.4193, -3.6930], [40.4240, -3.7178]],
    ['Atocha → Plaza de España', 'Da sud a nord-ovest', [40.4066, -3.6900], [40.4234, -3.7122]]] },
  stoccolma: { name: 'Stoccolma', flag: '🇸🇪', country: 'se', origin: [59.3260, 18.0700], races: [
    ['Palazzo Reale → Museo Vasa', 'Da Gamla stan a Djurgården', [59.3268, 18.0717], [59.3280, 18.0914]],
    ['Municipio → Fotografiska', 'Da Kungsholmen a Södermalm', [59.3268, 18.0543], [59.3176, 18.0857]],
    ['Stazione Centrale → Karlaplan', 'Fino a Östermalm', [59.3300, 18.0590], [59.3390, 18.0900]]] },
};

// rettangolo del centro (lat/lon) attorno al punto simbolo
export function capitalBox(c) {
  const [lat, lon] = c.origin;
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), kz = 111132;
  return { s: lat - CAPITAL_HALF / kz, n: lat + CAPITAL_HALF / kz, w: lon - CAPITAL_HALF / kx, e: lon + CAPITAL_HALF / kx };
}
