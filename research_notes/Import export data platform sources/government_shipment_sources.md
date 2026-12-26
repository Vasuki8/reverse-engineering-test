# Primary government sources of shipment-level import/export data (as of December 2026)

## How to read these notes: evidence status and claim labels

### Takeaway
No source page was opened. WebFetch failed with a name-resolution error on all three hosts tried (law.cornell.edu, govinfo.gov, ecfr.gov), which the tool attributes to this session's network settings, so fetching was stopped. Everything below rests on **WebSearch extracts** (search-engine summaries and quoted snippets of the cited pages), retrieved 25 December 2026. Treat field lists and legal wording as "reported by search extract, not read in full".

### Cited Findings
Labels used on every claim:
- **[Official]** = the cited page is a government or legislative source (or a verbatim copy of a law), seen through a search extract.
- **[Independent]** = academic, press, NGO, court-reporting or open-source project; not a seller of the data.
- **[Vendor claim]** = made by a company that sells trade data or related services.
- **[Inference]** = my conclusion from the cited findings.
- **"Not established"** = searched, no adequate source found. It does not mean "does not exist".

### Inferences
- [Inference] The label says who published the page, not that I verified the full text. Anything the final report quotes as law should be checked against the original first.

### Gaps
- Unread pages that matter most: 19 CFR 103.31 (eCFR), 91 FR 6074 (the February 2026 proposed rule), DIAN IN-IIT-0291/0292, SUNAT `estructura_bases.xls`, the Ecuador "Diccionario de datos", ARCA Disposición 219/2025 annex, Regulation (EU) 2026/2108.

## Country-by-country table (December 2026)

### Takeaway
Of the countries checked, the ones with an official record-level release that **includes company names** are the United States (vessel imports), Colombia, Peru, Uruguay, and Argentina (imports only, under a rule from October 2025). Chile, Paraguay, Ukraine and the Philippines release record-level files **without** company names. Ecuador releases declaration files, but whether they carry names was not established. For most of Asia and Africa, and for Mexico and Russia, no official named release was found even though vendors sell named records.

### Cited Findings

Sources for each row are in the country sections below; the last column gives the main one.

| Country | Official record-level release? | Channel | Fields reported | Cost | Lag / frequency | Company names? | Main source |
|---|---|---|---|---|---|---|---|
| **US – vessel imports** | Yes | CBP sells AMS manifest data under 19 CFR 103.31(e); press may inspect manifests | Carrier, vessel, voyage, port of unlading, manifest units; shipper, consignee and notify party name and address | "Production cost"; official dollar figure not established (vendor says ~$100/day) | Daily file covering previous 24 h | **Yes**, unless confidentiality requested | [eCFR](https://www.ecfr.gov/current/title-19/chapter-I/part-103/subpart-C/section-103.31) |
| **US – air, truck, rail imports** | No | – | – | – | – | – | [2d Cir. 2020](https://law.justia.com/cases/federal/appellate-courts/ca2/19-118/19-118-2020-09-17.html) (air) |
| **US – vessel exports** | Partial: outward manifests fall under 103.31, but filing is mostly paper; electronic rule only proposed | Outward manifests; bulk electronic channel not established | Not established for bulk | Not established | CBP typically receives data days after departure | Shipper name, unless confidentiality requested | [91 FR 6074](https://www.federalregister.gov/documents/2026/02/10/2026-02662/electronic-export-manifest-for-vessel-cargo) |
| **US – export filings (EEI/AES)** | No, exempt from disclosure | – | – | – | – | – | [15 CFR 30.60](https://www.ecfr.gov/current/title-15/subtitle-B/chapter-I/part-30/subpart-G/section-30.60) |
| **Chile** | Yes | Aduanas open data / datos.gob.cl | DIN (import) and DUS (export) declaration data; full list not established | Free (open data) | Not established | **No** | [Aduanas 2016](https://www.aduana.cl/aduanas-publica-informacion-de-importaciones-y-exportaciones-en-su-web/aduana/2016-09-30/162849.html) |
| **Colombia** | Yes | DIAN "Bases Estadísticas de Comercio Exterior" | Importer NIT, business name, address, phone, email (legal persons), tariff subheading; full list not established | Free | Monthly; ~45 days imports, ~35 days exports | **Yes** for companies; natural persons masked | [DIAN IN-IIT-0292](https://www.dian.gov.co/atencionciudadano/LMDP/Informacion-Innovacion-y-Tecnologia/Gobernanza-de-Datos-Analitica-y-Estudios-Economicos/Instructivos/IN-IIT-0292.pdf) |
| **Peru** | Yes | SUNAT/Aduanet weekly ZIP/DBF files, plus web queries | Importer ID and name; item file reportedly has supplier, brand, unit FOB, Incoterm | Described as free (secondary source) | Every 7 days; files stay online ~2 months | **Yes** | [Aduanet](http://www.aduanet.gob.pe/aduanas/informae/presentacion_bases_web.htm) |
| **Ecuador** | Yes | datosabiertos.gob.ec, CSV/ODS + API | Declarations (DAI/DAE/DAS); field list not established | Free, CC-BY | Periodic; Jan–Mar 2026 file seen | Not established | [Datos Abiertos EC](https://datosabiertos.gob.ec/dataset/datos-de-declaraciones-aduaneras-de-importacion-regimen-general) |
| **Uruguay** | Yes | DNA public FTP, daily DUA in XML | DUA date, RUT, importer/exporter name, 10-digit NCM, customs value, origin/destination, weight, customs office; no commercial description | Free | Daily | **Yes**, imports and exports | [DNA 2025 reply](https://www.aduanas.gub.uy/innovaportal/file/27289/1/expediente-2025-5-1-0004266-diego-tenenbaum-lion.pdf) |
| **Paraguay** | Yes | DNIT open data, monthly "Nivel Item" files | Item-level dispatch data from SOFIA system, back to 1997; XLSX/CSV/JSON | Free | Monthly files | **No**, dispatch number encrypted (third-party statement) | [datos.gov.py](https://www.datos.gov.py/dataset/portal-de-datos-abiertos-dna-py) |
| **Argentina – imports** | Yes, since 27 Oct 2025 | ARCA monthly publication, Disposición 219/2025 | 13 minimum items incl. customs office, declaration no., date, importer name; also transport, FOB/CIF, origin, tariff position | Not stated | Monthly, covering previous month | **Yes**, importer name; tax ID (CUIT) not evidenced | [Texto oficial](https://www.argentina.gob.ar/normativa/nacional/norma-419277/texto) |
| **Argentina – exports** | Restricted | Same | Year, month, customs office, transport, tariff position, destination | Not stated | Monthly | **No**; only where 3+ operators | [Texto oficial](https://www.argentina.gob.ar/normativa/nacional/norma-419277/texto) |
| **Bolivia** | Partly (statistical microdata) | INE public-use files / request | From DIM and DEX declarations | Not established | Not established | **No** for exports; not established for imports | [INE ANDA](https://anda.ine.gob.bo/index.php/catalog/50) |
| **Brazil** | No company-identified release | Comex Stat / MDIC open data | NCM, origin, port, state, municipality | Free | Not researched | **No**, tax secrecy | [CMRI decision 92/2024](https://www.gov.br/casacivil/pt-br/assuntos/colegiados/comissao-mista-de-reavaliacao-de-informacoes-cmri/decisoes-de-recurso-de-4a-instancia/sistema-deliberacoes/2024/decisao-92-2024-nup-25072-004132-2023-92.pdf) |
| **Mexico** | No official release found; pedimentos treated as confidential | – | – | – | – | **No** officially; vendors sell names | [Empower 2022](https://empowerllc.net/en/2022/11/09/armed-forces-customs-mexico/) |
| **Panama** | Not established | Open-data portal listed 0 datasets for customs; a third party says it extracts an ANA portal | CIF value, port, taxes (third party) | Not established | Not established | Third party offers company search | [Portal](https://www.datosabiertos.gob.pa/organization/) |
| **Costa Rica** | Not established | INEC statistics built from TICA declarations | Aggregates | – | – | None found | [INEC](https://sistemas.inec.cr/nada5.4/index.php/catalog/375) |
| **India** | No, since 25 Nov 2016 | Daily Lists Rules 2004 rescinded | – | – | – | Publishing identities is an offence since 2022 | [TPM](https://tpm.in/insights/availability-of-import-data-balancing-confidentiality-of-proprietary-information-the-legitimate-requirements-of-parties/) |
| **Philippines** | Yes, imports | BOC "Import Entries", monthly XLS | Item description, HS code, origin, values, duties | Free | Monthly | **No** in the 2014 release; current files not established | [BOC FOI inventory](https://customs.gov.ph/wp-content/uploads/2025/02/Bureau-of-Customs-FOI-Inventory-Report-2017-2024.pdf) |
| **Pakistan, Bangladesh, Sri Lanka** | Not established | – | – | – | – | Vendors sell names | see below |
| **Vietnam** | None found; law requires confidentiality | – | – | – | – | Vendors sell names | [Customs Law 2014](https://english.luatvietnam.vn/law-no-54-2014-qh13-dated-june-22-2014-of-the-national-assembly-on-customs-87932-doc1.html) |
| **Indonesia** | Not established | – | – | – | – | Not established | see below |
| **Turkey** | None found; law bars disclosure without consent | – | – | – | – | – | [Law 4458 art. 12](https://www.mevzuat.gov.tr/mevzuatmetin/1.5.4458.pdf) |
| **Ukraine** | Yes | data.gov.ua, State Customs Service, CSV/gzip | Operation-level declaration data, parties removed | Free | Listing updated 22 Sep 2026 | **No** | [data.europa.eu mirror](https://data.europa.eu/data/datasets/cf37fc56-2eb5-4b6c-81d2-d790e3264111?locale=en) |
| **Russia** | None found; even aggregates suspended Apr 2022, partly resumed 2023 | – | – | – | – | Leaked databases documented | [Garant, EAEU CC art. 356](https://base.garant.ru/71652992/f1a830178d95fe64ed4df664ef984d66/) |
| **Kazakhstan** | None found; confidentiality rule | – | – | – | – | Vendors sell names | [EAEU CC art. 356](https://base.garant.ru/71652992/f1a830178d95fe64ed4df664ef984d66/) |
| **Kenya, Ethiopia** | None found | Ethiopia: aggregate statistics only | – | – | – | Vendors sell records | see below |
| **EU member states** | No | Eurostat/national aggregates | – | – | – | **No** | [Reg. 2019/2152 art. 19](https://legislation.gov.uk/eur/2019/2152/contents/england/2019-11-27/data.pdf) |
| **UK** | Not shipment-level, but a **named trader list** exists | HMRC importer/exporter details | Name and address of traders | Free | Bulk files end for data from Jan 2027; search tool and API continue | **Yes** (list only) | [uktradeinfo](https://www.uktradeinfo.com/news/changes-to-how-you-can-access-uk-importer-and-exporter-details/) |
| **China** | No | GACC aggregates | – | – | – | **No**; vendor coverage ended 2018 | [GACC Order 242](https://www.gov.cn/gongbao/content/2018/content_5335387.htm) |

### Inferences
- [Inference] "Commercial platform covers country X" says nothing about whether X officially releases the data. The table shows many countries where vendors sell named records and no official named release was found.
- [Inference] Where a country publishes anonymised records (Chile, Paraguay, Ukraine, Philippines), a platform that shows company names must be adding them from another source or by matching. How is not established.

### Gaps
- Costs and lags marked "not established" could not be read from the source pages.
- "None found" for Asia and Africa rests on one or two searches per country, mostly in English.

## United States: what does 19 CFR 103.31 disclose, how is AMS data sold, why are air/truck/rail excluded, and what is the status of export data?

### Takeaway
US vessel **import** manifests have the clearest legal channel of the countries checked: CBP itself sells a daily AMS file with company names. Air is excluded because a federal appeals court read the statute as covering vessels only. US **export** data is much weaker: export filings are confidential by law, outward manifests are mostly paper, and the rule to make them electronic and more accessible was **still only proposed** as of late November 2026.

### Cited Findings

**Import manifests and the AMS product**
- [Official] 19 CFR 103.31(e) makes AMS manifest data available to interested members of the public on CD-ROM, for specific days or by subscription. Data with a confidentiality request is excluded. — [eCFR](https://www.ecfr.gov/current/title-19/chapter-I/part-103/subpart-C/section-103.31)
- [Official] The (e)(3) list includes shipper, consignee and notify party, each with name and address; flagged elements are deleted where confidentiality was requested. — [eCFR](https://www.ecfr.gov/current/title-19/chapter-I/part-103/subpart-C/section-103.31); same six elements reported in the [2013 CFR](https://www.govinfo.gov/content/pkg/CFR-2013-title19-vol1/pdf/CFR-2013-title19-vol1-sec103-31.pdf)
- [Official] Other listed elements include carrier code, vessel country code, vessel name, voyage number, port of unlading and manifest units. — [2025 CFR](https://www.govinfo.gov/content/pkg/CFR-2025-title19-vol1/pdf/CFR-2025-title19-vol1-sec103-31.pdf)
- [Official] The data is compiled daily and contains all manifest transactions made on the nationwide system in the last 24 hours. — [91 FR 6074](https://www.federalregister.gov/documents/2026/02/10/2026-02662/electronic-export-manifest-for-vessel-cargo)
- [Official] It is sold at the government's production cost. Subscriptions are billed monthly with the first month in advance, and cancelled with 10 days' written notice. — [2009 CFR](https://www.govinfo.gov/content/pkg/CFR-2009-title19-vol1/pdf/CFR-2009-title19-vol1-sec103-31.pdf); [91 FR 6074](https://www.federalregister.gov/documents/2026/02/10/2026-02662/electronic-export-manifest-for-vessel-cargo)
- [Vendor claim] Price is about $100 per day, or roughly $36,500 a year. Single seller's marketing page; no official figure found. — [Kirchner](https://www.kirchnerdata.com/cbp-customs-data)
- [Independent] A summary of the Federal Reserve paper on bill-of-lading data says vendors obtain the core transaction data through FOIA requests and that it is common across platforms. This differs from the subscription route in 103.31(e); not reconciled. — [Flaaen, Haberkorn & Lewis, listing](https://ideas.repec.org/p/fip/fedgfe/2021-66.html)
- [Independent] Shipment **values** are missing from bill-of-lading data. — [FEDS 2021-066](https://www.federalreserve.gov/econres/feds/files/2021066pap.pdf)

**Confidentiality requests**
- [Official] An importer or consignee (inward) or a shipper (outward) may ask CBP to withhold its name and address, including identifying marks and numbers. — [eCFR](https://www.ecfr.gov/current/title-19/chapter-I/part-103/subpart-C/section-103.31)
- [Official] Requests can be made by mail, email or an online application; the 2020 notice says the portal cuts processing to as little as 24 hours in most cases. — [85 FR, 22 May 2020](https://www.govinfo.gov/content/pkg/FR-2020-05-22/html/2020-10802.htm)
- [Official] A certification lasts two years. Sources differ on whether it runs from receipt ([eCFR](https://www.ecfr.gov/current/title-19/chapter-I/part-103/subpart-C/section-103.31)) or approval ([Cornell LII](https://www.law.cornell.edu/cfr/text/19/103.31)).

**Why air, truck and rail are missing**
- [Independent] *Panjiva v. CBP*, 975 F.3d 171 (2d Cir. 17 Sept 2020) affirmed dismissal of Panjiva and ImportGenius's attempt to get air manifests; the statute (19 U.S.C. 1431(c)) was read as covering waterborne vessels only. — [Justia](https://law.justia.com/cases/federal/appellate-courts/ca2/19-118/19-118-2020-09-17.html); district ruling: [DOJ summary](https://www.justice.gov/oip/panjiva-v-cbp-no-17-8269-2018-wl-4572251-sdny-sept-24-2018-oetken-j)
- [Independent] The statute's text still says "vessel or aircraft manifest", which is what the dispute was about. — [19 U.S.C. 1431, Cornell LII](https://www.law.cornell.edu/uscode/text/19/1431)
- [Vendor claim] House testimony (2023) says the law requires public disclosure only for cargo arriving by ship. Advocacy source; I believe the witness is from a trade-data company but did not confirm it. — [Kanko testimony](https://waysandmeans.house.gov/wp-content/uploads/2023/05/Kanko-Testimony.pdf)
- [Official] The **Manifest Modernization Act of 2025** (H.R. 2653, introduced 3 Apr 2025; S. 1259, introduced 2 Apr 2025) would extend disclosure to vessels, vehicles and aircraft and add HTS classification and country of origin. Both were in committee; no markup or vote found. — [H.R. 2653](https://www.congress.gov/bill/119th-congress/house-bill/2653/text); [S. 1259](https://www.congress.gov/bill/119th-congress/senate-bill/1259/all-info)

**US exports**
- [Official] Electronic Export Information filed in AES is exempt from public disclosure unless the Secretary of Commerce finds that contrary to the national interest (13 U.S.C. 301(g)). — [79 FR, 22 Aug 2014](https://www.federalregister.gov/documents/2014/08/22/2014-19972/foreign-trade-regulations-ftr-clarification-on-uses-of-electronic-export-information)
- [Official] Outbound cargo is traditionally declared on paper Form 1302A with copies of bills of lading. — [FR notice, 1 July 2026](https://www.federalregister.gov/documents/2026/07/01/2026-13270/agency-information-collection-activities-revision-extension-cargo-manifestdeclaration-stow-plan)
- [Official] CBP's electronic vessel export manifest test (2016–2023) covered about 6.7% of estimated submissions. — [Customs Bulletin, 13 May 2026](https://www.cbp.gov/sites/default/files/2026-05/vol_60_no_8_complete.pdf)
- [Official] The 2013 CFR edition restricted copying of consignee names and marks and numbers from **outward** manifests. — [2013 CFR](https://www.govinfo.gov/content/pkg/CFR-2013-title19-vol1/pdf/CFR-2013-title19-vol1-sec103-31.pdf)
- [Vendor claim] Descartes Datamyne says its US export data comes directly from electronic manifests ocean carriers file with CBP, updated weekly; its 2012 release names AES manifests. — [Datamyne US](https://www.datamyne.com/countries-covered-global-trade-data/north-america/united-states/); [2012 release](https://www.datamyne.com/knowledge-center/news/press-releases/datamyne-opens-online-access-to-details-of-us-export-transactions/)
- [Independent] PIERS is described as having reporters manually collect export bills of lading at US ports. Wikipedia; undated practice. — [Wikipedia](https://en.wikipedia.org/wiki/Port_Import/Export_Reporting_Service)

**Changes and proposals to December 2026**
- [Official] Proposed rule "Electronic Export Manifest for Vessel Cargo", 91 FR 6074, 10 Feb 2026, RIN 1651-AB59: mandatory advance electronic vessel export manifests, ending paper Form 1302A. — [Federal Register](https://www.federalregister.gov/documents/2026/02/10/2026-02662/electronic-export-manifest-for-vessel-cargo)
- [Official] The same proposal would amend 103.31 to expand public access to additional data elements listed in (a)(1), keep confidentiality requests, and replace CD-ROM with SFTP paid by wire transfer. — [Federal Register](https://www.federalregister.gov/documents/2026/02/10/2026-02662/electronic-export-manifest-for-vessel-cargo)
- [Independent] Comments closed 13 April 2026, and no final rule had appeared as of late November 2026. — [Maritime Exchange](https://www.maritimedelriv.com/2026/04/10/maritime-exchange-submits-comments-to-cbp-electronic-export-manifest-proposed-rulemaking/) (deadline); [ShipTLR guide](https://shiptlr.com/electronic-export-manifest/) (status; the extract did not say clearly which of two similar guides made the statement)
- [Official] The August 2026 Unified Agenda lists the rule, but search extracts conflicted on "Final Rule Stage" versus "Proposed Rule Stage". — [91 FR, 14 Aug 2026](https://www.federalregister.gov/documents/2026/08/14/2026-16605/unified-agenda-of-federal-regulatory-and-deregulatory-actions)
- [Independent] A separate **rail** export manifest rule was reported as final, effective 26 Oct 2026. Secondary source; nothing found saying it makes rail data public. — [ShipTLR guide](https://shiptlr.com/electronic-export-manifest/)

### Inferences
- [Inference] If the vessel export rule is finalised as proposed, US export coverage on commercial platforms could improve a lot, because today's electronic share is small. This is the most important pending change found.
- [Inference] Because AES filings are confidential, vendor references to "AES" most likely mean carrier manifests lodged through that system, not exporters' EEI filings. Not confirmed.
- [Inference] US platform records normally lack declared value and an official HS code: value is absent from bill-of-lading data, and the pending bill would add HTS classification. Such fields on platforms are probably estimated or assigned by the vendor.

### Gaps
- Official AMS price: not established.
- Truck and rail: no court ruling or regulation specific to them was found.
- Whether any rule was published in December 2026: not established.
- How each vendor physically obtains outward manifests today: not established.

## Latin America: which countries publish free record-level files, and with which fields?

### Takeaway
Of the regions checked, Latin America has the most free official microdata. Colombia, Peru and Uruguay publish company names; Argentina joined them for imports in October 2025. Chile and Paraguay publish records without names. Mexico and Brazil do not release company-level records, and Mexican data sold commercially has been reported as coming from insider leaks.

### Cited Findings

**Chile**
- [Official] Aduanas published import and export open data in September 2016, excluding personal data, reserved data and data that directly identifies the parties. — [Aduanas](https://www.aduana.cl/aduanas-publica-informacion-de-importaciones-y-exportaciones-en-su-web/aduana/2016-09-30/162849.html)
- [Official] It joined datos.gob.cl in March 2016 and planned to expand imports back to 2007 and exports to 2009. — [Aduanas](https://www.aduana.cl/nuevo-acceso-a-la-informacion-publica-de-aduanas/aduana/2016-04-28/164433.html)
- [Independent] A trade magazine says names, business names and RUT were removed in 2009 and 2016, citing the transparency council's interpretation. — [Negocios Globales](https://www.emb.cl/negociosglobales/articulo.mvc?xid=3162&ni=estadisticas-aduaneras-fundamentales-para-un-comercio-exterior-transparente)
- [Independent] An unofficial connector describes the DIN and DUS microdata as anonymised by design, with no RUT or name. — [DeberCívico](https://debercivico.cl/conectores/aduana/)

**Colombia**
- [Official] DIAN publishes its import and export bases free of charge, with provisional monthly figures from 2001. — [DIAN](https://www.dian.gov.co/dian/cifras/Paginas/Bases-Estadisticas-de-Comercio-Exterior-Importaciones-y-Exportaciones.aspx)
- [Official] DIAN does **not** suppress business name, NIT, phone, email or address for legal persons. Natural persons appear as NIT "0" / "PERSONA NATURAL". — [IN-IIT-0292](https://www.dian.gov.co/atencionciudadano/LMDP/Informacion-Innovacion-y-Tecnologia/Gobernanza-de-Datos-Analitica-y-Estudios-Economicos/Instructivos/IN-IIT-0292.pdf)
- [Official] Directories of importers and exporters are also published. — [IN-IIT-0298](https://www.dian.gov.co/atencionciudadano/LMDP/Informacion-Innovacion-y-Tecnologia/Gobernanza-de-Datos-Analitica-y-Estudios-Economicos/Instructivos/IN-IIT-0298.pdf)
- [Official] Validation takes 45 days (imports) and 35 days (exports) after the reference month; that page may be several years old. — [DIAN](https://www.dian.gov.co/dian/cifras/Paginas/Bases-Estadisticas-de-Comercio-Exterior-Importaciones-y-Exportaciones.aspx)
- [Official] The statistics office DANE, using the same records, withholds NIT and business name under statistical secrecy. — [DANE microdata](https://microdatos.dane.gov.co/index.php/catalog/473)

**Peru**
- [Official] SUNAT posts downloadable databases of definitive regimes every 7 days and keeps them online for two months. MA and MB are import files, X is exports. — [Aduanet](http://www.aduanet.gob.pe/aduanas/informae/presentacion_bases_web.htm)
- [Official] Web queries by tariff line include importer data, for ranges up to one year. — [SUNAT guide](https://cdn.www.gob.pe/uploads/document/file/1916496/Gu%C3%ADa%20de%20Accesoa%20la%20Informaci%C3%B3n%20-%20SUNAT%20-.pdf)
- **Superseded 26 Dec 2026:** the supplier column is hidden in the files checked; see verified_primary_pages.md.
- [Independent] A software project processing the files says MB carries supplier, brand, unit FOB and Incoterm. — [GitHub PR](https://github.com/agrimachmtgdo-ops/reynales-rastreo/pull/358)
- [Independent] A blog says the public queries are free and searchable by RUC or name. — [thesheriff.pe](https://thesheriff.pe/blog/consulta-de-importador-en-sunat-como-verificar-si-una-empresa-esta-habilitada)

**Uruguay**
- [Official] Article 43 of Law 19.438 authorises publication of DUA date, RUT or document number, trader name, 10-digit NCM, customs value, origin and destination, weight and customs office. — [IMPO](https://www.impo.com.uy/bases/leyes/19438-2016)
- [Official] Customs publishes this daily in XML on its FTP server; a 2025 reply says the commercial description is not covered. — [DNA 2025](https://www.aduanas.gub.uy/innovaportal/file/27289/1/expediente-2025-5-1-0004266-diego-tenenbaum-lion.pdf)
- [Official] The data-protection regulator found in 2019 that the publication is authorised by law. — [URCDP Dictamen 2/019](https://www.gub.uy/unidad-reguladora-control-datos-personales/comunicacion/publicaciones/resoluciones-dictamenes-informes-2019/dictamenes/dictamen-2019-12-marzo)

**Argentina**
- [Official] ARCA Disposición 219/2025 (Boletín Oficial, 27 Oct 2025) orders monthly publication of **all** import-for-consumption declarations from the previous month, including the importer's name, and repeals AFIP rules 302/2018 and 321/2019. — [Text](https://www.argentina.gob.ar/normativa/nacional/norma-419277/texto); [Boletín Oficial](https://www.boletinoficial.gob.ar/detalleAviso/primera/333451/20251027)
- [Official] Exports are published only where three or more operators are involved, without naming anyone. — [Text](https://www.argentina.gob.ar/normativa/nacional/norma-419277/texto)
- [Independent] The basis is Customs Code article 715 (dumping and subsidy detection). — [Trade News](https://tradenews.com.ar/arca-disposicion-219-2025-confidencialidad-informacion-aduanera/)
- [Independent] One blog applies the three-operator limit to imports as well; the official text and Trade News apply it to exports only. — [Blog del Contador](https://blogdelcontador.com.ar/news-46310-arca-publica-un-nuevo-regimen-sobre-confidencialidad-y-difusion-de-datos-de-comercio-exterior)

**Ecuador**
- [Official] SENAE publishes import and export declaration datasets (general and simplified regimes) as CSV/ODS under CC-BY, with a data dictionary and API. Files seen run from 2020 to 2025, and one January–March 2026 file. — [Import dataset](https://datosabiertos.gob.ec/dataset/datos-de-declaraciones-aduaneras-de-importacion-regimen-general); [SENAE datasets](https://datosabiertos.gob.ec/dataset/?organization=senae)

**Paraguay**
- [Official] The customs open-data portal holds SOFIA-system data from 1997, by month, in XLSX, CSV and JSON. — [datos.gov.py](https://www.datos.gov.py/dataset/portal-de-datos-abiertos-dna-py)
- [Independent] Current files are at DNIT, monthly, at item level. — [GitHub project](https://github.com/silvia-mov/comercio-exterior-paraguay-dnit-mic)
- [Vendor claim] The files identify each shipment only by an encrypted dispatch number, with no company name or RUC. — [Apify scraper page](https://apify.com/scrapers_lat/paraguay-customs-scraper)

**Bolivia**
- [Official] INE's export microdata comes from customs declarations, with exporter identifiers removed under statistical secrecy (Law 1405). — [INE ANDA](https://anda.ine.gob.bo/index.php/catalog/50)

**Brazil**
- [Official] A 2024 federal review decision says import-licence files contain importer and supplier information protected by tax secrecy. — [CMRI 92/2024](https://www.gov.br/casacivil/pt-br/assuntos/colegiados/comissao-mista-de-reavaliacao-de-informacoes-cmri/decisoes-de-recurso-de-4a-instancia/sistema-deliberacoes/2024/decisao-92-2024-nup-25072-004132-2023-92.pdf)
- [Vendor claim] Comex Stat aggregates by NCM, origin, port and state without importer CNPJ; specialist firms cross-match it with licence and Siscomex records to name importers. — [Logcomex](https://blog.logcomex.com/artigo/maiores-importadores-do-brasil-como-funciona-o-ranking-e-o-que-o-dado-de-comex-revela)

**Mexico**
- [Independent] Customs agency ANAM refused a freedom-of-information request for export pedimentos as confidential. The same NGO reports obtaining a sample of monthly databases that companies get through **leaks from customs insiders**. — [Empower, Nov 2022](https://empowerllc.net/en/2022/11/09/armed-forces-customs-mexico/)
- [Vendor claim] CargoFax sells pedimento line items with company names, RFC tax IDs and USD values, monthly since 2023. — [CargoFax](https://cargofax.co/coverage/mexico/)
- [Official] SAT's open-data portal has reports on pedimento numbers; no record-level file was seen. — [SAT](https://www.sat.gob.mx/minisitio/DatosAbiertos/dyp.html)

**Panama and Costa Rica**
- [Official] Panama's open-data portal showed 0 datasets for the customs authority. — [Portal](https://www.datosabiertos.gob.pa/organization/)
- [Vendor claim] PANADATA says its company-searchable customs section is extracted from the customs authority's portal. — [PANADATA](https://origin.panadata.net/en/customs)
- [Official] Costa Rica's INEC builds its statistics from TICA customs declarations; no public company-level file was found. — [INEC](https://sistemas.inec.cr/nada5.4/index.php/catalog/375)

### Inferences
- [Inference] For Colombia, Peru, Uruguay and (imports) Argentina, a buyer can get much of what platforms sell directly from government at no cost. The platform's added value there is cleaning, history and search.
- [Inference] Peru's short retention window means a multi-year history has to be archived week by week, which favours vendors with old archives.

### Gaps
- Full field lists for Chile, Colombia, Ecuador and Peru: the dictionary files could not be opened.
- Whether Colombia's **export** base names exporters in the same way: not directly confirmed.
- Whether Argentina's monthly files are actually online and complete: the rule is confirmed, delivery is not.
- Mexico: current position after the transparency body INAI was replaced in 2025 is not established.

## Asia, Africa and Eastern Europe: which have an official release, and where is the commercial channel unofficial or undisclosed?

### Takeaway
Only the Philippines and Ukraine were found to publish record-level files, both without company names. India stopped its official release in 2016 and criminalised publishing traders' identities in 2022. For Russia, leaks of customs databases are documented. For most other countries the vendors' channel is simply **not established**.

### Cited Findings

**India**
- [Independent] The Publication of Daily Lists of Imports and Exports Rules 2004 were rescinded by Notification 140/2016-Customs (NT), 25 Nov 2016, after industry complaints about leaked commercial information. — [TPM Solicitors](https://tpm.in/insights/availability-of-import-data-balancing-confidentiality-of-proprietary-information-the-legitimate-requirements-of-parties/)
- [Independent] Section 135AA of the Customs Act (Finance Bill 2022) makes it an offence to publish value, classification or quantity data with traders' identities, unless the law requires it or the trader authorises it; up to six months' imprisonment, a fine up to ₹50,000, or both. — [Indian Law Watch](https://indianlawwatch.com/publishing-confidential-export-import-data-may-now-lead-you-to-jail-new-section-135aa-for-customs-act-in-finance-bill-2022/); [section text](https://laws.llmadvocates.com/customs-act-1962/section/135AA)
- [Independent] Government publications are exempt. — [section text](https://laws.llmadvocates.com/customs-act-1962/section/135AA)
- [Independent] The Revenue Secretary said it targets people hacking and exploiting trade data. — [Business Standard](https://www.business-standard.com/article/economy-policy/sec-135aa-aimed-at-hackers-of-commercially-sensitive-trade-related-data-122020501101_1.html)
- Channel for Indian named data sold today: **not established**.

**Philippines**
- [Official] The Bureau of Customs' FOI inventory lists "Import Entries" as a public, monthly XLS file. — [BOC](https://customs.gov.ph/wp-content/uploads/2025/02/Bureau-of-Customs-FOI-Inventory-Report-2017-2024.pdf)
- [Independent] The first release (January 2014) covered over 88,000 items and did not include importer or consignee names. — [PortCalls](https://portcalls.com/ph-customs-publishes-imports-list-in-transparency-drive/); [World Customs Journal](https://www.worldcustomsjournal.org/article/93986-preliminary-insights-from-the-philippine-bureau-of-customs-imports-database.pdf)
- [Independent] A civic group compiled 65,163,468 import transactions for 2012–2025 from these files. — [BetterGov.PH](https://huggingface.co/datasets/bettergovph/open-customs-data)
- [Vendor claim] Resellers offer Philippine data with an importer-name field. Channel **not established**. — [Datarade listing](https://datarade.ai/data-products/philippines-customs-import-export-data-imexdbusiness)

**Vietnam**
- [Official] The 2014 Customs Law requires customs to keep information confidential, while allowing sharing with outside bodies under law. — [Law 54/2014/QH13](https://english.luatvietnam.vn/law-no-54-2014-qh13-dated-june-22-2014-of-the-national-assembly-on-customs-87932-doc1.html)
- [Independent] An older press report asked whether customs had "sold" confidential company information; Hanoi customs defended its system's security. Allegation only. — [NDH](https://ndh.vn/chuyen-thuong-truong/hai-quan-ban-thong-tin-mat-1160593.html)
- Commercial channel: **not established**.

**Pakistan, Bangladesh, Sri Lanka**
- [Vendor claim] Pakistani data is said to be compiled from bills of lading and invoices filed with customs; no legal channel is named. — [Planet Exim](https://www.planetexim.net/Pakistan-Import-Sample-Data.html)
- [Vendor claim] Bangladeshi data is said to come from official customs and shipping records. — [Eximpedia](https://www.eximpedia.app/product-is-import-data/coo-bangladesh)
- [Vendor claim] Sri Lankan records are sold with buyer and supplier fields. — [Volza](https://www.volza.com/p/medicine/import/import-in-sri-lanka/coo-bangladesh/)
- Official release or commercial channel for all three: **not established**.

**Indonesia**
- [Vendor claim] A trade-data company says Indonesia applies "active confidentiality" to customs data. — [TradeInt](https://tradeint.com/insights/trade-data-confidentiality-understanding-tradeints-approach/)
- Official release or commercial channel: **not established**.

**Turkey**
- [Official] Customs Law 4458, article 12: confidential customs information cannot be disclosed without the express permission of whoever supplied it, except where law or courts require. — [mevzuat.gov.tr](https://www.mevzuat.gov.tr/mevzuatmetin/1.5.4458.pdf)

**Ukraine**
- [Official] The State Customs Service publishes anonymised information on **specific** export-import operations as CSV, excluding paragraph 2 and other parts of Customs Code article 257(8). — [data.europa.eu mirror of data.gov.ua](https://data.europa.eu/data/datasets/cf37fc56-2eb5-4b6c-81d2-d790e3264111?locale=en); [Cabinet Resolution 936/2020](https://zakon.rada.gov.ua/laws/show/936-2020-%D0%BF)
- [Official] Paragraph 2 is the one listing declarant, sender, recipient, carrier and contract parties. — [Article 257 text](https://protocol.ua/ua/mitniy_kodeks_ukraini_stattya_257/)
- [Official] Data on specific companies may go only to pre-trial investigators and, on reasoned request, the antimonopoly body. — [Customs Code](https://zakon.rada.gov.ua/laws/show/4495-17/ed20230304#Text)
- [Vendor claim] Vendors sell Ukrainian records with consignee names or codes. Channel **not established**. — [TradeImeX](https://www.tradeimex.com/ukraine-import)

**Russia and Kazakhstan**
- [Official] Article 356 of the Eurasian Economic Union Customs Code, which applies in both, bars officials from disclosing commercial, tax and other protected secrets received by customs. — [Garant](https://base.garant.ru/71652992/f1a830178d95fe64ed4df664ef984d66/)
- [Independent] Russia suspended publication even of aggregate trade statistics in April 2022, then partly resumed about a year later. — [Forbes.ru](https://www.forbes.ru/biznes/463365-tamozna-vremenno-ostanovila-publikaciu-statistiki-po-importu-i-eksportu); [Interfax](https://www.interfax.ru/russia/890721)
- [Independent] In 2020 prosecutors flagged a full 2012–2019 customs database for sale on a darknet site; an expert cautioned the listing might be fake. — [E Hacking News](https://www.ehackingnews.com/2020/03/the-prosecutors-office-identified-leak.html)
- [Independent] Such databases were reported on sale as early as 2005. — [Schneier](https://www.schneier.com/blog/archives/2005/07/russiaa_black-.html)
- [Independent] The Insider, as reported, found that 2025 Russian customs data lacks about 180 categories of complex goods. How the outlet got the data was not stated in the extract. — [LIGA](https://biz.liga.net/en/all/all/novosti/vvezti-mojno-prakticheski-chto-ugodno-poyavilis-zakrytye-dannye-ob-obhode-rossiey-sanktsiy)
- [Official] An accession-era copy of Kazakhstan's customs code deems customs information confidential, with listed exceptions. — [WTO copy](https://www.wto.org/english/thewto_e/acc_e/kaz_e/wtacckaz39_leg_1.pdf)

**Kenya and Ethiopia**
- [Vendor claim] Vendors sell Kenyan records and cite official customs records without documenting any release. — [Kenya Trade Data](https://www.kenyatradedata.com/import-data-kenya)
- [Official] Ethiopia's statistical service publishes quarterly aggregates built from customs data. — [ESS Q4 2024](https://ess.gov.et/wp-content/uploads/2025/03/external-merchandise-trade-statistics-fourth-quarter-2024.pdf)
- Record-level official release in either country: **not established**.

**Cross-country**
- [Vendor claim] Datamyne says its international data comes from "authorized government sources" in each country, one to two months after the transaction. No country-by-country list or legal basis was seen. — [Datamyne FAQ](https://www.datamyne.com/our-product/faq/what-is-the-source-of-Datamyne-global-trade-data/)
- [Vendor claim] Export Genius cites customs records, official trade sources and shipping documents. — [Export Genius](https://www.exportgenius.in/our-data)
- [Independent] The World Bank's Exporter Dynamics Database was built on exporter-level customs data supplied mostly by government agencies; only a few providers let outside researchers see the raw data. — [EDD technical note](https://thedocs.worldbank.org/en/doc/673671553113300420-0050022019/original/CompanionTechnicalNote201602.pdf)

### Inferences
- [Inference] Selling Indian records with named parties sits uneasily with section 135AA. That is a legal and compliance risk for a buyer or reseller, not a finding that any vendor broke the law.
- [Inference] The World Bank material shows governments do share microdata under controlled terms, so "customs data exists" is not evidence of a public or licensed commercial channel.
- [Inference] Vendor wording such as "sourced from customs" should be treated as unverified unless the vendor names the agency and legal basis.

### Gaps
- No enforcement case under section 135AA was found.
- Statutory confidentiality rules for Pakistan, Bangladesh, Sri Lanka, Indonesia, Kenya and Ethiopia were not found.
- No evidence was found tying any named vendor to a Russian leak.

## Why is there no shipment-level data for the EU and, after about 2018, China? Which confidentiality rules apply?

### Takeaway
In the EU, customs law protects information supplied in confidence, and trade statistics are published only as aggregates with extra suppression on request. In China, a 2018 customs order bars release of statistics containing trade secrets and unauthorised sale of customs data. Vendor coverage of China also ends in 2018, but no source found states that the order caused it.

### Cited Findings

**EU**
- [Official] Article 12 of the Union Customs Code (Reg. 952/2013) governs communication of information and data protection. Only the heading was visible. — [legislation.gov.uk copy](https://www.legislation.gov.uk/eur/2013/952/article/12/adopted?view=plain)
- [Official] A **new** Union Customs Code, Regulation (EU) 2026/2108 of 16 September 2026, sets up an EU Customs Authority and repeals Reg. 952/2013. — [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2026/2108/oj/eng)
- [Official] Under it, data that is confidential by nature or supplied in confidence must be protected, with exceptions where EU or national law allows disclosure. Copies disagree on the article number. — [EUR-Lex](https://eur-lex.europa.eu/legal-content/EN-MT/TXT/?uri=CELEX%3A32026R2108&from=EN)
- [Official] Regulation (EU) 2019/2152, article 19, covers confidentiality in disseminating trade-in-goods statistics. — [Contents](https://legislation.gov.uk/eur/2019/2152/contents/england/2019-11-27/data.pdf)
- [Official] This is "passive confidentiality": published **aggregates** are suppressed only if a trader who could be identified asks. — [Statistics Denmark](https://www.dst.dk/ext/4774216640577/0/direktion/1-12-Please-take-care-of-our-data-(pdf)--pdf); [Finnish Customs](https://tulli.fi/statistics/suppression)

**UK (for contrast)**
- [Official] HMRC publishes names and addresses of importers and exporters. For data from January 2027 the bulk files stop, and access moves to a search tool and API. — [uktradeinfo](https://www.uktradeinfo.com/news/changes-to-how-you-can-access-uk-importer-and-exporter-details/)

**China**
- [Official] GACC Order 242 (2018) on customs statistics: article 19 bars publishing or providing statistical information involving trade secrets; article 32 binds staff to secrecy; article 33 bars selling customs statistics or electronic data without customs authorisation. — [State Council Gazette](https://www.gov.cn/gongbao/content/2018/content_5335387.htm); [gov.cn](https://www.gov.cn/zhengce/zhengceku/2018-12/31/content_5446633.htm)
- [Official] GACC guidance: companies may query only their own trade data, not that of other named companies. — [customs.gov.cn](http://www.customs.gov.cn/eportal/ui?articleKey=559838&columnId=536816&pageId=536816)
- [Independent] Panjiva's China coverage runs 2011–2018. — [Stanford GSB Library](https://libguides.stanford.edu/c.php?g=1084769&p=8148991&t=157354)
- [Independent] Researchers write that China stopped making its bill-of-lading data available. — [Flaaen et al. 2023](https://www.justinrpierce.com/index_files/Flaaen_etal_BOL_2023.pdf)
- [Independent] World Bank indicators for China come from confidential firm-level customs data and are not public. — [Reproducibility package](https://reproducibility.worldbank.org/catalog/94)

### Inferences
- [Inference] The timing of Order 242 and the 2018 end of vendor coverage fits a cause-and-effect story, but causation is **not established**.
- [Inference] Platforms advertising current China or EU company-level trade are probably showing partner-country records (for example US import manifests naming a Chinese shipper), not Chinese or EU customs data. Not confirmed vendor by vendor.
- [Inference] Passive confidentiality explains suppressed aggregates. The absence of company-level EU files follows from customs and statistical secrecy more generally.

### Gaps
- Full text of UCC article 12 and of the new code's confidentiality articles was not read; its application date was not found.
- Regulation 223/2009 on statistical confidentiality was not confirmed in search results.
- Order 242's exact effective date and article 72 of China's Customs Law were not confirmed.
- No Chinese official notice announcing an end to company-level data was found.
