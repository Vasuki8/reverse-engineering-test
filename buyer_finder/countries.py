"""Country codes used in the source files, as two-letter ISO codes."""


def _table(text):
    return {item[:3]: item[3:] for item in text.split()}


# UN M49 / ISO 3166 numbers. Colombia has used these since its January 2025 files.
ISO_NUMBERS = _table(
    "004AF 008AL 010AQ 012DZ 016AS 020AD 024AO 028AG 031AZ 032AR 036AU 040AT 044BS 048BH 050BD 051AM 052BB "
    "056BE 060BM 064BT 068BO 070BA 072BW 074BV 076BR 084BZ 086IO 090SB 092VG 096BN 100BG 104MM 108BI 112BY "
    "116KH 120CM 124CA 132CV 136KY 140CF 144LK 148TD 152CL 156CN 158TW 162CX 166CC 170CO 174KM 175YT 178CG "
    "180CD 184CK 188CR 191HR 192CU 196CY 203CZ 204BJ 208DK 212DM 214DO 218EC 222SV 226GQ 231ET 232ER 233EE "
    "234FO 238FK 239GS 242FJ 246FI 248AX 250FR 254GF 258PF 260TF 262DJ 266GA 268GE 270GM 275PS 276DE 288GH "
    "292GI 296KI 300GR 304GL 308GD 312GP 316GU 320GT 324GN 328GY 332HT 334HM 336VA 340HN 344HK 348HU 352IS "
    "356IN 360ID 364IR 368IQ 372IE 376IL 380IT 384CI 388JM 392JP 398KZ 400JO 404KE 408KP 410KR 414KW 417KG "
    "418LA 422LB 426LS 428LV 430LR 434LY 438LI 440LT 442LU 446MO 450MG 454MW 458MY 462MV 466ML 470MT 474MQ "
    "478MR 480MU 484MX 492MC 496MN 498MD 499ME 500MS 504MA 508MZ 512OM 516NA 520NR 524NP 528NL 531CW 533AW "
    "534SX 535BQ 540NC 548VU 554NZ 558NI 562NE 566NG 570NU 574NF 578NO 580MP 581UM 583FM 584MH 585PW 586PK "
    "591PA 598PG 600PY 604PE 608PH 612PN 616PL 620PT 624GW 626TL 630PR 634QA 638RE 642RO 643RU 646RW 652BL "
    "654SH 659KN 660AI 662LC 663MF 666PM 670VC 674SM 678ST 682SA 686SN 688RS 690SC 694SL 702SG 703SK 704VN "
    "705SI 706SO 710ZA 716ZW 724ES 728SS 729SD 732EH 740SR 744SJ 748SZ 752SE 756CH 760SY 762TJ 764TH 768TG "
    "772TK 776TO 780TT 784AE 788TN 792TR 795TM 796TC 798TV 800UG 804UA 807MK 818EG 826GB 831GG 832JE 833IM "
    "834TZ 840US 850VI 854BF 858UY 860UZ 862VE 876WF 882WS 887YE 894ZM ")

# Argentine customs codes, from "ANEXOVII_Paises.csv" in ARCA's RG 1452 tables.
# Free zones, dependent territories and undetermined origins are left out on purpose.
ARGENTINA = _table(
    "101BF 102DZ 103BW 104BI 105CM 107CF 108CG 109CD 110CI 111TD 112BJ 113EG 115GA 116GM 117GH 118GN 119GQ "
    "120KE 121LS 122LR 123LY 124MG 125MW 126ML 127MA 128MU 129MR 130NE 131NG 132ZW 133RW 134SN 135SL 136SO "
    "137SZ 139TZ 140TG 141TN 142UG 144ZM 149AO 150CV 151MZ 152SC 153DJ 155KM 156GW 157ST 158NA 159ZA 160ER "
    "161ET 162SD 163SS 200AR 201BB 202BO 203BR 204CA 205CO 206CR 207CU 208CL 209DO 210EC 211SV 212US 213GT "
    "214GY 215HT 216HN 217JM 218MX 219NI 220PA 221PY 222PE 223PR 224TT 225UY 226VE 232SR 233DM 234LC 235VC "
    "236BZ 237AG 238KN 239BS 240GD 242AW 243BQ 244CW 245SX 301AF 302SA 303BH 304MM 305BT 306KH 307LK 308KP "
    "309KR 310CN 312PH 313TW 315IN 316ID 317IQ 318IR 319IL 320JP 321JO 322QA 323KW 324LA 325LB 326MY 327MV "
    "328OM 329MN 330NP 331AE 332PK 333SG 334SY 335TH 337VN 341HK 344MO 345BD 346BN 348YE 349AM 350AZ 351GE "
    "352KZ 353KG 354TJ 355TM 356UZ 357PS 358TL 401AL 404AD 405AT 406BE 407BG 409DK 410ES 411FI 412FR 413GR "
    "414HU 415IE 416IS 417IT 418LI 419LU 420MT 421MC 422NO 423NL 424PL 425PT 426GB 427RO 428SM 429SE 430CH "
    "431VA 435CY 436TR 438DE 439BY 440EE 441LV 442LT 443MD 444RU 445UA 446BA 447HR 448SK 449SI 450MK 451CZ "
    "453ME 454RS 501AU 503NR 504NZ 505VU 506WS 512FJ 513PG 514KI 515FM 516PW 517TV 518SB 519TO 520MH 521MP ")

NAMES = {"XC": "Ceuta", "XK": "Kosovo", "XL": "Melilla"} | dict(item.strip().split(" ", 1) for item in (
    "AD Andorra; AE United Arab Emirates; AF Afghanistan; AG Antigua and Barbuda; AI Anguilla; AL Albania; AM "
    "Armenia; AO Angola; AQ Antarctica; AR Argentina; AS American Samoa; AT Austria; AU Australia; AW Aruba; "
    "AX Åland Islands; AZ Azerbaijan; BA Bosnia and Herzegovina; BB Barbados; BD Bangladesh; BE Belgium; BF "
    "Burkina Faso; BG Bulgaria; BH Bahrain; BI Burundi; BJ Benin; BL Saint Barthélemy; BM Bermuda; BN Brunei; "
    "BO Bolivia; BQ Caribbean Netherlands; BR Brazil; BS Bahamas; BT Bhutan; BV Bouvet Island; BW Botswana; "
    "BY Belarus; BZ Belize; CA Canada; CC Cocos (Keeling) Islands; CD DR Congo; CF Central African Republic; "
    "CG Congo; CH Switzerland; CI Côte d'Ivoire; CK Cook Islands; CL Chile; CM Cameroon; CN China; CO "
    "Colombia; CR Costa Rica; CU Cuba; CV Cabo Verde; CW Curaçao; CX Christmas Island; CY Cyprus; CZ Czechia; "
    "DE Germany; DJ Djibouti; DK Denmark; DM Dominica; DO Dominican Republic; DZ Algeria; EC Ecuador; EE "
    "Estonia; EG Egypt; EH Western Sahara; ER Eritrea; ES Spain; ET Ethiopia; FI Finland; FJ Fiji; FK "
    "Falkland Islands (Malvinas); FM Micronesia; FO Faroe Islands; FR France; GA Gabon; GB United Kingdom; GD "
    "Grenada; GE Georgia; GF French Guiana; GG Guernsey; GH Ghana; GI Gibraltar; GL Greenland; GM Gambia; GN "
    "Guinea; GP Guadeloupe; GQ Equatorial Guinea; GR Greece; GS South Georgia and the South Sandwich Islands; "
    "GT Guatemala; GU Guam; GW Guinea-Bissau; GY Guyana; HK Hong Kong; HM Heard Island and McDonald Islands; "
    "HN Honduras; HR Croatia; HT Haiti; HU Hungary; ID Indonesia; IE Ireland; IL Israel; IM Isle of Man; IN "
    "India; IO British Indian Ocean Territory; IQ Iraq; IR Iran; IS Iceland; IT Italy; JE Jersey; JM Jamaica; "
    "JO Jordan; JP Japan; KE Kenya; KG Kyrgyzstan; KH Cambodia; KI Kiribati; KM Comoros; KN Saint Kitts and "
    "Nevis; KP North Korea; KR South Korea; KW Kuwait; KY Cayman Islands; KZ Kazakhstan; LA Laos; LB Lebanon; "
    "LC Saint Lucia; LI Liechtenstein; LK Sri Lanka; LR Liberia; LS Lesotho; LT Lithuania; LU Luxembourg; LV "
    "Latvia; LY Libya; MA Morocco; MC Monaco; MD Moldova; ME Montenegro; MF Saint Martin; MG Madagascar; MH "
    "Marshall Islands; MK North Macedonia; ML Mali; MM Myanmar; MN Mongolia; MO Macao; MP Northern Mariana "
    "Islands; MQ Martinique; MR Mauritania; MS Montserrat; MT Malta; MU Mauritius; MV Maldives; MW Malawi; MX "
    "Mexico; MY Malaysia; MZ Mozambique; NA Namibia; NC New Caledonia; NE Niger; NF Norfolk Island; NG "
    "Nigeria; NI Nicaragua; NL Netherlands; NO Norway; NP Nepal; NR Nauru; NU Niue; NZ New Zealand; OM Oman; "
    "PA Panama; PE Peru; PF French Polynesia; PG Papua New Guinea; PH Philippines; PK Pakistan; PL Poland; PM "
    "Saint Pierre and Miquelon; PN Pitcairn; PR Puerto Rico; PS Palestine; PT Portugal; PW Palau; PY "
    "Paraguay; QA Qatar; RE Réunion; RO Romania; RS Serbia; RU Russia; RW Rwanda; SA Saudi Arabia; SB Solomon "
    "Islands; SC Seychelles; SD Sudan; SE Sweden; SG Singapore; SH Saint Helena; SI Slovenia; SJ Svalbard and "
    "Jan Mayen; SK Slovakia; SL Sierra Leone; SM San Marino; SN Senegal; SO Somalia; SR Suriname; SS South "
    "Sudan; ST Sao Tome and Principe; SV El Salvador; SX Sint Maarten; SY Syria; SZ Eswatini; TC Turks and "
    "Caicos Islands; TD Chad; TF French Southern Territories; TG Togo; TH Thailand; TJ Tajikistan; TK "
    "Tokelau; TL Timor-Leste; TM Turkmenistan; TN Tunisia; TO Tonga; TR Turkey; TT Trinidad and Tobago; TV "
    "Tuvalu; TW Taiwan; TZ Tanzania; UA Ukraine; UG Uganda; UM United States Minor Outlying Islands; US "
    "United States; UY Uruguay; UZ Uzbekistan; VA Vatican City; VC Saint Vincent and the Grenadines; VE "
    "Venezuela; VG British Virgin Islands; VI US Virgin Islands; VN Vietnam; VU Vanuatu; WF Wallis and "
    "Futuna; WS Samoa; YE Yemen; YT Mayotte; ZA South Africa; ZM Zambia; ZW Zimbabwe ").split(";"))

HOME = "IN"  # the country whose exporters this program is for
EU = tuple("AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split())
