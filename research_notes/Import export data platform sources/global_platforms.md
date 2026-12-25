# Global / US-centric shipment-data platforms: sources, coverage, fields, enrichment, access (as of 25 December 2026)

**How this was read. This limits every finding below.**
- WebFetch failed (host did not resolve, consistent with the session's network policy) on all five pages tried: support.importgenius.com, importgenius.com, panjiva.com, wrds-www.wharton.upenn.edu, federalreserve.gov. No further fetches were attempted.
- **No page cited here was opened.** Every finding comes from WebSearch, which returns a machine-written summary with short excerpts of the pages. Wording may be paraphrased, page dates are mostly unknown, and older cached versions are mixed with current ones.
- **†** = the search tool attributed the statement to that vendor or result set but did not say which page. The link is the most likely page, not a confirmed one.

**Labels:** [VC] vendor claim · [ID] independently documented (regulator, academic, government lab) · [3P] third-party blog, review or aggregator, low reliability · [INF] inference by this researcher.

## What does each vendor itself state about its source?

### Takeaway
For US imports, ImportGenius, Panjiva, Datamyne, PIERS, ImportYeti and Trademo all name the same origin: ocean manifests / bills of lading filed with US Customs and Border Protection (CBP), several naming the Freedom of Information Act (FOIA). Outside the US, vendors say "customs agencies" or, in the more candid cases (Sayari, ImportYeti for Mexico), an unnamed third-party reseller. No vendor text found names the specific agency or supplier per non-US country.

### Cited Findings

**Common US legal basis**
- [ID] CBP makes manifest data from its Automated Manifest System available to the public on CD-ROM at the government's production cost, compiled daily and covering the last 24 hours of transactions — [19 CFR 103.31, eCFR](https://www.ecfr.gov/current/title-19/chapter-I/part-103/subpart-C/section-103.31)
- [ID] Importers/consignees can file a certification for confidential treatment; renewals are due at least 60 days before expiry — [19 CFR 103.31, eCFR](https://www.ecfr.gov/current/title-19/chapter-I/part-103/subpart-C/section-103.31)
- [ID] Federal Reserve authors: Panjiva acquires US data by collecting bills of lading from CBP, available under FOIA. Firms can ask CBP to redact their identity in the shipper or consignee field, a main source of missing data — [FEDS 2021-066](https://www.federalreserve.gov/econres/feds/files/2021066pap.pdf)

**ImportGenius**
- [VC] US records come from ocean manifests that carriers file with CBP, obtained via FOIA — [FAQ](https://www.importgenius.com/faq) †
- [VC] Non-US data is "sourced directly from each country's customs bureau"; it is also described as legally obtained and proprietary — [FAQ](https://www.importgenius.com/faq) †
- [VC] The US government releases only maritime shipment data, so US imports and exports are ocean only — [US imports page](https://www.importgenius.com/how-it-works/our-datasets/us-imports) †

**Panjiva (S&P Global)**
- [VC] Product page: data from 22 countries — [S&P product page](https://www.spglobal.com/market-intelligence/en/solutions/products/panjiva-supply-chain-intelligence). Its research page says 30 sources, including contact information on over 10 million businesses — [Panjiva research](https://panjiva.com/research)
- [VC] The API exposes the data-source list through a metadata endpoint on api.panjiva.com, so the authoritative list sits behind a login — [API spec](https://panjiva.com/api-guide/spec)

**Descartes Datamyne**
- [VC] US import bills of lading come from CBP filings, added within 24 hours of CBP receipt — [datamyne.com](https://www.datamyne.com/)
- [VC] US export bills of lading come from the electronic manifests ocean carriers file with CBP, updated weekly — [US page](https://www.datamyne.com/countries-covered-global-trade-data/north-america/united-states/)
- [VC] A separate layer is official census (aggregate) statistics, arriving one to two months after official release — [Why Datamyne](https://www.datamyne.com/about-us/why-customers-choose-descartes-datamyne/)

**PIERS (S&P Global)**
- [VC, summarised in search; page not pinned] US import data comes from CBP and reconciles two inputs: vessel manifests from shipping companies and CBP automated-manifest data from all US ports — [PIERS FAQ .docx](https://www.spglobal.com/docs/PIERS-FAQ_252750110913046532.docx) †
- [VC] Marketplace listing: US waterborne import and export data covering 100% of US port locations — [S&P Marketplace, PIERS](https://www.marketplace.spglobal.com/en/datasets/bill-of-lading-piers-(277)) †

**ImportYeti** (full treatment in its own section below)
- [VC] US ocean imports come directly from bills of lading filed with CBP — [Where does ImportYeti get its data?](https://www.importyeti.com/faqs/where-does-importyeti-get-its-data)

**Trademo**
- [VC] AWS listings for US imports and exports name CBP as the source — [AWS: US Imports Data](https://aws.amazon.com/marketplace/pp/prodview-ei2gunhs6akus), [AWS: US Exports Data](https://aws.amazon.com/marketplace/pp/prodview-5p2t26j5yz5he)
- [VC] FAQ: public and private sources "including US CBP, Logistics players, Ocean Carriers etc." — [Trademo FAQs](https://www.trademo.com/faqs)
- [VC] Directory page: records drawn from customs declarations, bills of lading and shipping manifests — [Directories](https://www.trademo.com/directories)

**Tendata**
- [VC] Data from customs authorities, commercial databases and internet databases — [tendata.com](https://www.tendata.com/) †
- [VC] A second version says customs authorities, shipping companies and official statistical agencies — [Which import/export data are public](https://www.tendata.com/blogs/provider/11180.html) †
- [VC] Chinese site: data obtained from lawful, compliant *commercial public channels* (商业公开渠道) — [tendata.cn/data](https://www.tendata.cn/data) †

**Sayari** — the most candid of the group
- [VC] Trade data is sourced from "a consortium of supply chain participants, including freight forwarders and global feeders, based on their bills of lading prior to shipping" — [Sayari coverage docs](https://documentation.sayari.com/sayari-library/coverage/coverage)
- [VC] For several countries the original database "is not in the public domain, and it is only available as bulk data via a license with a third-party data partner" (partner not named) — [Sayari coverage docs](https://documentation.sayari.com/sayari-library/coverage/coverage)
- [VC] Japan and South Korea: directly from authorities or indirectly from forwarders/feeders — [Sayari coverage docs](https://documentation.sayari.com/sayari-library/coverage/coverage)

**Altana**
- [VC] Graph built from bills of lading and customs records from "premier trade-data providers and customs authorities" (providers not named) — [Altana Help Center](https://docs.altana.ai/concepts/supply-chain-graph/article.html)
- [VC] UK G-Cloud document (May 2024): corporate registry data, commercially sourced customs declarations, and non-public shipment data from exclusive logistics partnerships powering >52% of proprietary graph relationships — [G-Cloud service definition](https://assets.applytosupply.digitalmarketplace.service.gov.uk/g-cloud-14/documents/720356/497937330966590-service-definition-document-2024-05-03-2349.pdf)
- [VC via press] About 60% of the map's information comes from first-party customer data — [Fortune, Feb 2026](https://fortune.com/2026/02/24/how-one-ai-company-is-helping-businesses-navigate-trumps-new-tariff-chaos-following-the-supreme-court-ruling/). This is not the same measure as the 52%.

### Inferences
- [INF] For US imports, vendors compete on cleaning, matching and interface, not on source: CBP sells the same feed to anyone.
- [INF] A shared wholesale layer probably sits behind many non-US datasets. Sayari admits a licensed third-party partner, ImportYeti admits a vendor for Mexico, and Altana cites "trade-data providers". No page found names a wholesaler, so this stays unproven.

### Gaps
- The named ImportGenius support article, Panjiva data-sources page, WRDS page and FEDS PDF were not opened.
- No vendor statement was found naming the agency or supplier per non-US country.
- Whether a given vendor buys direct from CBP or through a reseller is not established for anyone.

## Which fields are raw, and which are derived or estimated? Where do dollar values come from?

### Takeaway
US ocean bills of lading supply parties, ports, vessel, weight, containers and a free-text description. In US data, HS code, TEU and dollar value are generally vendor-made, and the vendors largely say so. Where a method is described (PIERS, Datamyne), dollar values come from applying average values from official trade statistics to the shipment. In many non-US declaration datasets, value and HS code are declared.

### Cited Findings

**Raw US fields**
- [ID] Bills of lading typically include shipper and consignee names and addresses, goods description, vessel and carrier, ports of loading/unloading, weight, quantity and container information — [FEDS 2021-066](https://www.federalreserve.gov/econres/feds/files/2021066pap.pdf)

**Dollar value (US)**
- [ID] Value is not required on a bill of lading; Panjiva attempts an estimate, and over 60% of observations have missing shipment value. The authors filled values using PIERS estimates — [FEDS 2021-066](https://www.federalreserve.gov/econres/feds/files/2021066pap.pdf)
- [VC] S&P white paper (Feb 2020): most countries report tariff values, "but the US and Brazil do not" — [Ship to Shore](https://www.spglobal.com/content/dam/spglobal/mi/en/documents/general/Ship-to-Shore-Mapping-the-Global-Supply-Chain-with-Panjiva-Shipping-Data-in-Xpressfeed.pdf)
- [VC] PIERS: estimated value is a PIERS estimate "based on various factors" and is "not derived from any of the declared values", which are not publicly available — [PIERS FAQ .docx](https://www.spglobal.com/docs/PIERS-FAQ_252750110913046532.docx)
- [ID, older] PIERS value = average value from a reference table (drawing on Department of Commerce waterborne values) × shipment metric tons — [Lawrence Livermore report UCRL-TR-225708](https://www.osti.gov/servlets/purl/900161)
- [VC] PIERS podcast: no value figure exists for US shipments, "so we created a value", mapping to an HTS code with a machine-learning model — [The Decisive, S3 E16](https://www.spglobal.com/market-intelligence/en/news-insights/podcasts/the-decisive/the-decisive-season-3-ep-16-piers-review-anchoring-decisions-in-trade-data)
- [VC] Datamyne: values calculated by matching US bills of lading to Census data — [Why Datamyne](https://www.datamyne.com/about-us/why-customers-choose-descartes-datamyne/); 2014 release says Census transaction data, CIF basis, broken out by HS code — [press release](https://www.datamyne.com/knowledge-center/news/press-releases/datamyne-provides-calculated-values-us-maritime-import-cargos/)
- [VC] ImportGenius: values/prices are not included in US bills of lading — [BoL database page](https://www.importgenius.com/features/bill-of-lading-database); declared value is available for most non-US datasets — [FAQ](https://www.importgenius.com/faq)
- [VC] ImportYeti: no value field on US imports except CIF shipments — [Dataset info](https://www.importyeti.com/dataset-info)
- [VC] Trademo: AWS imports listing calls the field "shipment value"; the exports listing calls it "Estimated Shipment Value" — [imports](https://aws.amazon.com/marketplace/pp/prodview-ei2gunhs6akus), [exports](https://aws.amazon.com/marketplace/pp/prodview-5p2t26j5yz5he). **Wording conflict:** the imports listing does not flag the value as an estimate.

**HS code (US)**
- [ID] CBP forms require product descriptions but not HS codes; Panjiva assigns codes by searching descriptions and flags imputed codes — [Flaaen et al. 2023](https://www.justinrpierce.com/index_files/Flaaen_etal_BOL_2023.pdf) †
- [VC] S&P words it differently: "In the US, product codes are removed by Customs", so Panjiva imputes them — [Ship to Shore](https://www.spglobal.com/content/dam/spglobal/mi/en/documents/general/Ship-to-Shore-Mapping-the-Global-Supply-Chain-with-Panjiva-Shipping-Data-in-Xpressfeed.pdf). **Conflict on the reason, not on the imputation.**
- [VC] Datamyne: US HS codes assigned from descriptions by machine learning — [Why Datamyne](https://www.datamyne.com/about-us/why-customers-choose-descartes-datamyne/)
- [VC] PIERS specialists parse descriptions and assign HS codes (six-digit) — [PIERS page](https://ihsmarkit.com/products/piers.html)
- [VC] ImportGenius: US HS codes are "algorithmically imputed" — [Mexico data page](https://www.importgenius.com/how-it-works/our-datasets/mexico); its webinar says AI infers them and leaves ambiguous ones blank — [webinar](https://www.importgenius.com/webinars/global-trade-intelligence-in-the-age-of-ai-new-tools-new-frontiers) †. **Its BoL and US-import pages list HS code without that flag** — [BoL page](https://www.importgenius.com/features/bill-of-lading-database)
- [VC] ImportYeti's data dictionary marks HS code as *raw provider data* — [Data dictionary](https://www.importyeti.com/data-dictionary). **Conflicts with the statements above that US manifests carry no HS code.**

**TEU, company names, contacts, other enrichment**

| Platform | Added on top (all [VC] unless marked) |
|---|---|
| Panjiva | TEU imputed from container information and other shipment characteristics [ID] ([FEDS](https://www.federalreserve.gov/econres/feds/files/2021066pap.pdf)); company cross-reference table to Capital IQ ([GitHub guide](https://github.com/S-P-Quantamental/Ship-to-Shore-Mapping-the-Global-Supply-Chain-with-Panjiva-Shipping-Data-in-Xpressfeed)); D-U-N-S search † |
| PIERS | Consistent weight and TEU across consolidated shipments, multiple commodities and filing errors ([PIERS page](https://ihsmarkit.com/products/piers.html) †); Dun & Bradstreet company data in PIERS Prospects 2.0, joined on D-U-N-S ([PIERS page](https://ihsmarkit.com/products/piers.html) †) |
| Datamyne | Company names unified against Dun & Bradstreet ([2026 PDF](https://www.datamyne.com/wp-content/blogs.dir/1/files/2026/06/ps_descartes_datamyne_comprehensive.pdf)); D-U-N-S in exports ([forwarders page](https://www.descartes.com/resources/knowledge-center/descartes-datamynetm-freight-forwarders-solution)); NVOCC/VOCC identification ([knowledge center](https://www.descartes.com/resources/knowledge-center/descartes-datamyne)); verified contacts in some cases ([US import page](https://www.datamyne.com/countries-covered-global-trade-data/us-import-data/)) |
| ImportGenius | Imputed HS code. Contact enrichment not confirmed; one aggregator says contact data is not stated on the pricing page [3P] ([outfound.ai](https://outfound.ai/compare/importgenius) †) |
| ImportYeti | Cleaned company name, shipment counts, contact details, geocoding, China concentration, 3/6/12-month TEU totals, all marked "ImportYeti derived" ([Data dictionary](https://www.importyeti.com/data-dictionary)); "Est. Freight Cost" shown with no method found ([company page](https://www.importyeti.com/company/store) †) |
| Trademo | Standardised company names ([FAQs](https://www.trademo.com/faqs)); product keywords ([AWS](https://aws.amazon.com/marketplace/pp/prodview-ei2gunhs6akus)); USD trade value on profiles; employee-level contact credits in the PRO plan [3P] ([Capterra](https://www.capterra.com/p/215710/Trademo-Intel/) †) |
| Tendata | 500M+ companies and 850M+ "verified business contacts" with title, phone and email; contact supplier not named ([tendata.com](https://www.tendata.com/) †) |
| Altana | Entity resolution into a company graph; federated customer data ([Help Center](https://docs.altana.ai/concepts/supply-chain-graph/article.html)) |
| Sayari | Shipments linked to corporate entities; suppliers/buyers carry latest shipment date and shipment count ([API guide](https://documentation.sayari.com/api/guides/trade-search-suppliers-buyers)) |

**Fields exposed per record, as published**
- **ImportGenius** [VC]: importer, overseas factory/shipper, consignee, product, arrival date, port of entry, container number, vessel name, country of origin. Latin America: products, consignees, HS codes. Russia/Ukraine: products, suppliers, consignees, prices — [BoL page](https://www.importgenius.com/features/bill-of-lading-database) †, [additional countries](https://www.importgenius.com/how-it-works/additional-countries)
- **Panjiva** [VC]: arrival date, shipper, consignee, ports of lading/unlading, weight, vessel, commodity description, HS/HTS/SIC, container type, TEU, LCL, value (USD) — [S&P product page](https://www.spglobal.com/market-intelligence/en/solutions/products/panjiva-supply-chain-intelligence). Xpressfeed names seen: `panjivaUSImport2018`, `panjivaRecordId`, `shpmtOrigin`, `volumeTEU`, `panjivaCompanyCrossRef`, `panjivaHSClassification` — [GitHub guide](https://github.com/S-P-Quantamental/Ship-to-Shore-Mapping-the-Global-Supply-Chain-with-Panjiva-Shipping-Data-in-Xpressfeed) †. Non-US sample records show FOB value, item unit price and an ad valorem estimate code — [sample record](https://panjiva.com/Carnes-El-Quincho-Ltda/23557292) †
- **Datamyne** [VC]: container type/size, carrier, LCL/FCL, TEU, origin, standardised names and addresses, master and house bills — [datamyne.com](https://www.datamyne.com/); 52 fields per bill in 2014 — [press release](https://www.datamyne.com/knowledge-center/news/press-releases/datamyne-provides-calculated-values-us-maritime-import-cargos/)
- **PIERS** [VC]: master/house bill numbers, vessel details and flag, shipper, consignee, origin/destination, goods description, weight, container numbers, containerised status, six-digit HS code, estimated value — [PIERS page](https://www.spglobal.com/market-intelligence/en/solutions/products/piers). Consignee and notify party are for US imports only — † same result set
- **ImportYeti** [VC]: API bill-of-lading record has 103 fields, including `bol_number`, `bol_type`, `inbond_type`, `master_bol_number`, `has_master_data`, two manifest-confidentiality flags and `arrival_date`; most of the other names were not visible — [BoL endpoint](https://docs.importyeti.com/docs/reference/v1.0-bol-number). The data dictionary has 161 fields — [Data dictionary](https://www.importyeti.com/data-dictionary)
- **Trademo** [VC]: 100+ raw and enriched elements: arrival date, bill type/number, HS code, shipment value, TEU, weight, HAZMAT, vessel, shipper, carrier, consignee, notify party, container load/number/details, manifest number, product keywords, ports — [AWS imports](https://aws.amazon.com/marketplace/pp/prodview-ei2gunhs6akus)
- **Tendata** [VC]: importer/exporter names, HS code and description, product name, specification, price, quantity, origin/destination, date, ports, carrier, bill number — [tendata.cn/data](https://www.tendata.cn/data) †
- **Sayari** [VC]: `hs_codes`, product descriptions, buyer/supplier, arrival/departure dates, value, weight, identifiers (including bill number), `sources` label — [Shipments API guide](https://documentation.sayari.com/api/guides/trade-search-shipments)

### Inferences
- [INF] Any US ocean dollar figure should be treated as modelled, even where the label is just "value". Two vendors' estimates can differ for the same bill because the HS code feeding the value lookup is itself inferred.
- [INF] ImportYeti's "raw provider data" tag may mean "as received from our supplier", not "as filed with CBP". That would fit an HS code added upstream, but it is unproven.

### Gaps
- No current PIERS, Panjiva or Trademo valuation method was found; the PIERS formula rests on an older government report.
- The exact CBP data-element list was not confirmed: search excerpts of 19 CFR 103.31 disagreed. Check the eCFR text for HS code and value.
- Full data dictionaries for Panjiva (Xpressfeed), PIERS, ImportGenius and Trademo were not reached.

## Which countries are covered at shipment level, and where do vendors contradict themselves?

### Takeaway
Real shipment-level coverage is roughly 14–35 countries for the US-centric vendors. Headline figures of 190–230 countries appear to include aggregate statistics. Almost every vendor's own pages disagree on the count, and ImportGenius alone shows five different numbers.

### Cited Findings

**Count conflicts**

| Platform | Conflicting published figures [VC] |
|---|---|
| ImportGenius | 20+ ([FAQ](https://www.importgenius.com/faq) †); 21+ ([pricing](https://www.importgenius.com/pricing)); 22+ ([older page](https://w3.importgenius.com/global-import-export-data) †); 23+ ([coverage page title](https://www.importgenius.com/features/global-data-coverage)); 25+ ([homepage](https://www.importgenius.com/)) |
| Panjiva | 14 active (Feb 2020 [white paper](https://www.spglobal.com/content/dam/spglobal/mi/en/documents/general/Ship-to-Shore-Mapping-the-Global-Supply-Chain-with-Panjiva-Shipping-Data-in-Xpressfeed.pdf)); 17 ([FEDS](https://www.federalreserve.gov/econres/feds/files/2021066pap.pdf), [ID]); 19 ([query library](https://www.marketplace.spglobal.com/en/support/query-library/query-(4601))); 21 ([Marketplace](https://www.marketplace.spglobal.com/en/datasets/panjiva-supply-chain-intelligence-(22))); 22 ([product page](https://www.spglobal.com/market-intelligence/en/solutions/products/panjiva-supply-chain-intelligence)); "30 sources" ([research](https://panjiva.com/research)) |
| Datamyne | 190+ ([article](https://www.datamyne.com/knowledge-center/trade-data/turn-global-trade-data-into-actionable-global-trade-intelligence-with-descartes-datamyne/)); 230 markets ([knowledge center](https://www.descartes.com/resources/knowledge-center/descartes-datamyne)); over 180 (page not pinned). Share of world trade: 75%+ ([2026 PDF](https://www.datamyne.com/wp-content/blogs.dir/1/files/2026/06/ps_descartes_datamyne_comprehensive.pdf)) vs more than 80% (same article) |
| PIERS | US + 13 ([Marketplace](https://www.marketplace.spglobal.com/en/datasets/bill-of-lading-piers-(277)) †); 14 including US and Brazil ([2021 flyer](https://cdn.ihsmarkit.com/www/pdf/0621/MT-GlobalTradeAnalyticsSuite-Flyer-Feb-2021.pdf?utm_campa%2525E2%252580%2525A6=)); 17 ([2022 paper](https://www.spglobal.com/content/dam/spglobal/mi/en/documents/general/research-analysis/Shipping_factors_Uncovering_the_impact_of_imports_and_exports.pdf) †); US + 18 ([current page](https://www.spglobal.com/market-intelligence/en/solutions/products/piers)) |
| Trademo | 190+ overall with shipment records for 30+ ([Intel page](https://www.trademo.com/intel)); 35+ ([Panjiva comparison](https://www.trademo.com/intel/compare/panjiva)); US ocean imports only ([FAQ](https://www.trademo.com/faqs), apparently stale) |
| Tendata | 228+ countries/regions ([tendata.com](https://www.tendata.com/)); customs data for 228, commercial 198, internet 172 (vendor-style comparison, page not pinned); 64 countries' customs data + 42 countries' statistics, and separately 82 countries' real-time customs transactions ([tendata.cn](https://www.tendata.cn/data) †) |
| Sayari | Trade data covers more than 60 countries ([press release](https://sayari.com/resources/newsroom/sayari-announces-major-expansion-of-global-supply-chain-data/)) |

**Country lists**
- **ImportGenius** [VC], [FAQ](https://www.importgenius.com/faq): India, Indonesia, Kazakhstan, Pakistan, Philippines, Sri Lanka, Vietnam, Uzbekistan; Russia, Ukraine, Turkey; Argentina, Bolivia, Chile, Colombia, Costa Rica, Ecuador, Mexico, Panama, Panama Canal, Peru, Paraguay, Uruguay, Venezuela; Cameroon; plus the US. Counted by this researcher: 24 non-US countries (Panama Canal is a separate dataset, not a country), 25 with the US. That matches the "25+" claim.
- **ImportGenius date ranges** [VC], [pricing page](https://www.importgenius.com/pricing): Russia Jan 2011–Mar 2025; Ukraine Jan 2011–May 2026; Mexico Jan 2021–May 2026; India Jan 2018–Feb 2026; Vietnam Jan 2024–Aug 2026; Chile imports Jan 2006–Oct 2026; Costa Rica Jan 2011–Dec 2021. **The older [add-ons page](https://www.importgenius.com/how-it-works/additional-countries) conflicts:** India from 2011, Vietnam from 2018, Mexico from 2015.
- **Panjiva** [ID], [FEDS](https://www.federalreserve.gov/econres/feds/files/2021066pap.pdf): Bolivia, Brazil, Chile, China, Colombia, Costa Rica, Ecuador, India, Mexico, Panama, Pakistan, Paraguay, Peru, Sri Lanka, Uruguay, US, Venezuela. The current product page adds at least Philippines and Vietnam [VC].
- **Panjiva dataset table, Feb 2020** [VC], [white paper](https://www.spglobal.com/content/dam/spglobal/mi/en/documents/general/Ship-to-Shore-Mapping-the-Global-Supply-Chain-with-Panjiva-Shipping-Data-in-Xpressfeed.pdf) (the search tool inferred some column meanings):

| Country | Modes | From | Update | Lag |
|---|---|---|---|---|
| US | Maritime only | Jul 2007 | Daily | 1–7 days |
| Mexico | All | Jan 2011 | Monthly | about 1–2 months |
| India | All | Jan 2016 | Monthly | about 1–2 months |
| Sri Lanka | Air, maritime | Jan 2016 | Monthly | not seen |
| Brazil | Maritime only | Jul 2004 | Monthly | 1–2 months |
| Chile | All | Jan 2009 | Monthly | 1–3 months |
| Colombia | All | Feb 2007 | Monthly | 2–3 months |
| Peru | not seen | not seen | Weekly | not seen |
| China | not seen | 2011–2018, **ended** | – | – |

- **PIERS** [VC], [PIERS pages](https://www.spglobal.com/market-intelligence/en/solutions/products/piers): importer and exporter names for Central America, Chile, Ecuador, India, Pakistan, Mexico, Peru, Vietnam, Turkey; company-level detail for Colombia, Costa Rica, Panama, Paraguay, Uruguay, Argentina (Argentina importer names only). Brazil appears only in the 2021 flyer.
- **Datamyne** [VC]: bills of lading strongest for the US and Central America; census statistics for US, Canada, Mexico — [North America](https://www.datamyne.com/countries-covered-global-trade-data/north-america/). Declarations for India, Pakistan, Sri Lanka, Vietnam; census only for Australia, China, Japan, South Korea — [Asia-Pacific](https://www.datamyne.com/countries-covered-global-trade-data/asia-pacific/). 17 Latin American countries including Argentina, Brazil, Chile, Colombia — [Latin America](https://www.datamyne.com/countries-covered-global-trade-data/latin-america/). EMEA page names EU states, UK, Middle East, South Africa with no record type stated — [EMEA](https://www.datamyne.com/countries-covered-global-trade-data/emea/)
- **Tendata** [VC]: says its product mix is bill of lading, customs declaration, statistical and **mirror** data — [tendata.com](https://www.tendata.com/) †
- **Sayari** [VC]: India (sea, land, air), Mexico, Vietnam, Malaysia, South Korea, Japan listed; US listed as imports by sea only — [coverage docs](https://documentation.sayari.com/sayari-library/coverage/coverage), [older coverage page](https://learn.sayari.com/coverage-list)

### Inferences
- [INF] ImportGenius's spread of counts looks like pages updated at different times as datasets were added (Vietnam, Pakistan and Cameroon were a [later announcement](https://www.importgenius.com/press-releases/new-datasets-for-vietnam-pakistan-and-cameroon-announced)), plus differences over counting the US and Panama Canal.
- [INF] "Covered" can mean "historic archive". ImportGenius's Costa Rica data stops in Dec 2021 and Russia in Mar 2025; Panjiva's China data stops in 2018.
- [INF] Real non-US lag varies widely by country. On the same ImportGenius pricing page, India (to Feb 2026) ends eight months before Chile (to Oct 2026).
- [INF] The Tendata 64 + 42 figure is likely closer to real official-source coverage than 228+, with mirror data filling the rest. The age of the 64 + 42 page is unknown.

### Gaps
- Full current lists for Panjiva (22), PIERS (18), Trademo (30+/35+) and Tendata were not visible. Tendata's own pages give differing lists.
- No vendor except Tendata was found describing mirror data, and Tendata does not say which countries are mirrored.

## Does ImportYeti use only US CBP data, and how can it be free?

### Takeaway
No longer only US CBP data. The free tier is US sea imports from CBP. Paid tiers add US exports, US air, customs clearance records and Mexico data, the last from an unnamed vendor. It is a freemium business with paid plans and API credits; that the public CBP feed is cheap enough to give away is inference, not an ImportYeti statement.

### Cited Findings

**Source statements, which differ**
- [VC] "Collected through a combination of U.S. Customs and Border Protection (CBP) and Homeland Security" — [Dataset info](https://www.importyeti.com/our-data)
- [VC] US ocean imports come directly from bills of lading filed with CBP; ocean only — [FAQ: data source](https://www.importyeti.com/faqs/where-does-importyeti-get-its-data)
- [3P] Obtained all bills of lading from January 2015 through a freedom of information request to US Customs — [Bellingcat toolkit](https://bellingcat.gitbook.io/toolkit/more/all-tools/importyeti)
- [VC] Mexico comes from a third-party vendor that pulls it from port authorities; the method is not disclosed — [Dataset info](https://www.importyeti.com/dataset-info)

**Datasets, history and lag** [VC], [Dataset info](https://www.importyeti.com/dataset-info)

| Dataset | From | Lag |
|---|---|---|
| US imports | 2015 | None stated; daily, but "not real-time" |
| US exports | 2015 | 30–60 days |
| Mexico | 2021 (**[pricing page](https://www.importyeti.com/pricing/supply-chain) † says 2018**) | 60 days |
| Customs clearance | 2023 | 365 days |

**Stated limits** [VC], [Dataset info](https://www.importyeti.com/dataset-info): no cargo value except CIF shipments; some importers' records withheld on request; 85% of Mexico shipments lack the foreign entity name; customs clearance has no product or supplier detail.

**Free versus paid**
- [VC] Free tier is US sea data only; US air is on Professional and Enterprise — [pricing](https://www.importyeti.com/pricing/logistics) †
- [VC] Professional $50/month, or $600 billed annually, per user; Enterprise from $1,000 per organisation per month; 30-day access $130 per user — [pricing](https://www.importyeti.com/pricing/supply-chain) †
- [VC] API billed separately on Professional and included with Enterprise. Company search, supplier search and the last-updated check are free; other endpoints use credits — [API credits](https://docs.importyeti.com/docs/credits). **Conflict:** the credits page excerpt says 1 credit per record; the [bill-of-lading endpoint](https://docs.importyeti.com/docs/reference/v1.0-bol-number) says 0.1.
- [VC] Began in 2020 as a free bill of lading database; founder listed as David Applegate — [About](https://www.importyeti.com/about). Some reviews say 2021 [3P].
- [3P] Reviews attribute the free model to wanting to give back to e-commerce sellers and mention voluntary donations — [mywifequitherjob.com](https://mywifequitherjob.com/importyeti/) †

### Inferences
- [INF] It can be free because the underlying record is public, sold by CBP at production cost, and US-only data needs no per-country licences. The free tier then feeds paid seats and API credits. ImportYeti was not found stating this itself.
- [INF] Third-party guides calling ImportYeti "completely free" or "US only" describe an older version.

### Gaps
- No official explanation of the free model or of the CBP data cost was found.
- The origin of the US air data is not stated in anything seen. It conflicts with ImportGenius's statement that the US government releases only maritime data. "Customs clearance" source is also unexplained.

## Refresh lag, history start, API/export access and public pricing

### Takeaway
Where stated, US import data is refreshed about daily and non-US data typically monthly, often with one to three months' lag. ImportYeti's prices were seen on its own pages; ImportGenius has a public pricing page, but the figures here come from aggregators. No firm public price was found for S&P, Datamyne, Trademo, Tendata, Altana or Sayari.

### Cited Findings

| Platform | Refresh / lag | History start | API / export | Public price |
|---|---|---|---|---|
| ImportGenius | US daily, others about monthly [VC] ([FAQ](https://www.importgenius.com/faq) †) | US imports 2006 ([BoL page](https://www.importgenius.com/features/bill-of-lading-database) †) **vs 2016 on another page**; US exports Jan 2014 | API on Enterprise [3P]; 1,000 rows/month and 25 searches/day on Essentials Flex [3P]; 30,000 rows/month on Essentials annual [3P] ([outfound.ai](https://outfound.ai/compare/importgenius) †) | Essentials $183/mo annual or $229/mo flexible [3P] ([PricingSaaS](https://pricingsaas.com/companies/importgenius)); Pro $449/mo or $4,310/yr, Global Enterprise $1,999/mo [3P] †; older $149/$199/$399 still circulating [3P] |
| Panjiva | US daily, 1–7 days; most others monthly. [ID] US several times a week, others about a two-month delay ([Flaaen et al.](https://www.justinrpierce.com/index_files/Flaaen_etal_BOL_2023.pdf) †) | 2007 imports, 2009 exports [ID] ([FEDS](https://www.federalreserve.gov/econres/feds/files/2021066pap.pdf)) | REST API with bulk export ([spec](https://panjiva.com/api-guide/spec)); Capital IQ Pro, Workbench, Snowflake, Xpressfeed ([Marketplace](https://www.marketplace.spglobal.com/en/datasets/panjiva-supply-chain-intelligence-(22))); WRDS | None found |
| Datamyne | US imports within 24 h of CBP receipt; US exports weekly; census 1–2 months [VC] ([US page](https://www.datamyne.com/countries-covered-global-trade-data/north-america/united-states/)) | US imports 2004, US exports 2008, most of Latin America 2007 [VC] ([Why Datamyne](https://www.datamyne.com/about-us/why-customers-choose-descartes-datamyne/)) | Unlimited searches and downloads on the US plan ([pricing page](https://www.datamyne.com/our-product/datamyne-pricing/)); API not confirmed | Annual subscription, no figure published |
| PIERS | US daily, six days a week; non-US monthly [VC] ([2021 flyer](https://cdn.ihsmarkit.com/www/pdf/0621/MT-GlobalTradeAnalyticsSuite-Flyer-Feb-2021.pdf?utm_campa%2525E2%252580%2525A6=)) | US 2003 online ([PIERS page](https://www.spglobal.com/market-intelligence/en/solutions/products/piers)) | S&P Marketplace dataset | None found |
| ImportYeti | See its section | 2015 | API, PowerQuery | Free; $50/user/mo; from $1,000/org/mo [VC] |
| Trademo | US daily, international weekly or monthly ([pricing](https://www.trademo.com/intel/pricing)). **FAQ versions conflict:** 1–2 days vs weekly with 10–12 days' lag ([FAQs](https://www.trademo.com/faqs)) | US imports Jan 2014 ([AWS](https://aws.amazon.com/marketplace/pp/prodview-ei2gunhs6akus)) **vs Jan 2018** ([older FAQ](https://www.trademo.com/faqs)) | [Shipments API](https://www.trademo.com/apis/global-trade-shipments-api) with HS, party, port, date, weight and value filters; AWS datafeeds | Not public; [3P] figures conflict ($10/mo, ~$99/mo, INR 7,128–21,528) ([pricingnow](https://pricingnow.com/question/trademo-intel-pricing/) †) |
| Tendata | "As fast as every 3 days", varies by country [VC] ([tendata.com](https://www.tendata.com/) †) | Not found | Download/export included ([tendata.cn](https://www.tendata.cn/news/news3042.html) †); API not found | No price list; articles say from about RMB 30,000, billed yearly [VC or affiliated] ([tendata.cn](https://www.tendata.cn/news/news3042.html) †) |
| Sayari | Not stated; one source label reads "January 2023 – Present" ([API guide](https://documentation.sayari.com/api/guides/trade-search-shipments)) | Varies by source | Documented REST API | None found |
| Altana | Not stated | Not found | Federated deployments ([pitch-deck write-up](https://startupfundraising.com/library/articles/altana-pitch-deck-teardown), [3P]) | None found |

- [VC] Trademo's AWS US imports set: about 135M shipments, 50k–100k added daily; US exports: 18M+ shipments, updated monthly — [imports](https://aws.amazon.com/marketplace/pp/prodview-ei2gunhs6akus), [exports](https://aws.amazon.com/marketplace/pp/prodview-5p2t26j5yz5he) †
- [VC] Trademo totals: 3B+ shipment records, 15M+ company profiles — [pricing](https://www.trademo.com/intel/pricing). Tendata: 10B+ records — [tendata.com](https://www.tendata.com/). Sayari: 10.6B+ vs "12B+" records across its own pages, covering all record types — [manufacturing page](https://sayari.com/enterprise/manufacturing/) †

### Inferences
- [INF] PIERS (2003), Datamyne (2004), ImportGenius (2006) and Panjiva (2007) have the deepest US archives; ImportYeti (2015) and Trademo (2014) start later. This matters for time-series work, less for finding buyers.

### Gaps
- No university library guide comparing these platforms was found, and no Panjiva, ImportGenius or Tendata listing was seen on Snowflake, AWS or Datarade (Panjiva's Snowflake delivery is stated on S&P's own Marketplace).
- ImportGenius prices come from aggregators, not its own page. Confirm them on [importgenius.com/pricing](https://www.importgenius.com/pricing).
- To upgrade these findings from search excerpts to pages read, the session's network settings would need to allow at least: importgenius.com, support.importgenius.com, panjiva.com, spglobal.com, marketplace.spglobal.com, datamyne.com, importyeti.com, docs.importyeti.com, trademo.com, tendata.com, documentation.sayari.com, docs.altana.ai, federalreserve.gov, wrds-www.wharton.upenn.edu, ecfr.gov.
