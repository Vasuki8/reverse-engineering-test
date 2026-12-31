# Pages actually opened and read (25 Dec 2026)

**Status:** everything here was read on the vendor's own live page. Where it conflicts with the other notes files, which rest on search-engine extracts, this file wins. These are still vendor statements: reading the page proves what the vendor says, not that it is true.

## Access results

| Site | Result |
|---|---|
| importyeti.com | Read normally |
| panjiva.com | Read normally (public API guide) |
| volza.com | HTTP 403, Cloudflare block page. Not read. |
| seair.co.in | HTTP 403, Cloudflare JavaScript/cookie check. Not read. |
| importgenius.com | Bot-check page ("Client Challenge") instead of content. Not read. |

No attempt was made to get round the three refusals. Everything about Volza, Seair and ImportGenius remains search-extract only.

## Panjiva (S&P Global): public API guide

Source: https://panjiva.com/api-guide/data-selection/data-sources

- **Documented data sources.** Imports and exports unless noted: US, Bolivia, Brazil, China, Chile, Colombia, Costa Rica, Ecuador, Indonesia, India, Sri Lanka, Mexico, Pakistan, Panama, Peru, Philippines, Paraguay, Turkey, Uruguay, Venezuela, Vietnam (21 countries with import/export feeds). Also listed without a direction: Russia, Ukraine, Uzbekistan, Kazakhstan, Ethiopia, "vietnam-china" and a second "philippines" entry. That is 26 distinct countries (own count from the list).
- The guide does not say which feeds are still being updated. It says "Not all data-sources are available to every customer."
- **Item-level feeds** exist for Bolivia, Costa Rica, India, Mexico and Turkey (both directions) and Chile (imports).
- The `global` source holds only the last 5 years. Individual sources have no date limit.
- The guide does not name the agency or supplier behind any feed.

Source: https://panjiva.com/api-guide/data-schemas/shipments
- **Common shipment fields:** record_id, data_source_country, trade_direction, description or items, shipper, consignee, port_of_lading, port_of_unlading. "The exact data-points which are returned for a shipment are specific to each data-source and trade direction." Full per-country schemas need an authenticated API call, so they were not read.

Source: https://panjiva.com/api-guide/data-schemas/companies
- **Company fields:** ccn_id, name, country, profile_url, record_count, corporate_info. Corporate information comes from S&P Capital IQ Pro.

Source: https://panjiva.com/ - claims 9 million companies, over 2 billion shipment records, "35% of global trade flows", and contact details for over 1 million companies.

## ImportYeti

### Where the data comes from
Source: https://www.importyeti.com/faqs/where-does-importyeti-get-its-data

| Dataset | Stated origin | Modes | Main limits |
|---|---|---|---|
| US imports | Bills of lading filed with US Customs and Border Protection | Ocean | Value usually absent; some importers confidential |
| US exports | "U.S. government trade and customs records"; ocean bills of lading | Ocean | No consignee or notify party |
| US customs clearance | US government liquidation records | Ocean, air, truck, rail | No product detail, no supplier |
| Mexico imports/exports | Customs declarations from SAT, through an outside supplier that sources them from port authorities. "We do not publish that supplier's method." | Ocean, air, truck, rail | About 85% of rows do not name the foreign company |

- This explains ImportYeti's "US air data": it comes from liquidation records, not air manifests, so there is no conflict with air manifests being non-public. (https://www.importyeti.com/faqs/do-you-include-air-shipment-data)
- Manifest confidentiality does not remove liquidation records. A confidential importer can still show up there with port and broker. (https://www.importyeti.com/faqs/what-is-manifest-confidentiality-and-why-do-companies-like-tesla-and-nvidia-have-missing-shipments)

### History and lag
Source: https://www.importyeti.com/dataset-info
- US imports: from 2015, daily, no added delay. US exports: from 2015, 30-60 day lag. Mexico: from 2021, 60 day lag. US clearance: from 2023, 365 day lag.
- **Conflict:** this page says all four update daily. The FAQ says exports, Mexico and clearance update monthly. (https://www.importyeti.com/faqs/why-does-some-data-have-delays-and-how-often-is-each-dataset-updated)

### Fields: raw versus derived
Source: https://www.importyeti.com/data-dictionary (all five tabs read; row counts match the counts shown on the page)

| Dataset | Fields | Raw provider data | ImportYeti derived |
|---|---|---|---|
| US Import | 161 | 36 | 125 |
| US Export | 63 | 25 | 38 |
| Mexico Import | 81 | 44 | 37 |
| Mexico Export | 87 | 42 | 45 |
| Liquidation | 50 | 14 | 36 |

- **US import, raw:** bol_number, master_bol_number, bol_bill_type, inbond_type, arrival_date, company_basename, company_address, company_country, port_of_entry, port_of_entry_code, supplier_name, supplier_address, shipping_port, shipping_port_code, hs_code, product_description_raw, marks_&_numbers_raw, carrier_scac_code, vessel_country_code, vessel_code, vessel_name, final_clearing_destination, estimated_arrival_date, teu, quantity, quantity_unit, weight, notify_party_name, notify_party_address, container_types, container_desc_code, containers, container_service_types, voyage, place_of_receipt, cif
- **US export, raw:** bol_number, master_bol_number, bol_bill_type, arrival_date, company_basename, company_address, company_country, port_of_entry, port_of_entry_code, shipping_port, shipping_port_code, hs_code, product_description_raw, carrier_scac_code, carrier, vessel_country_code, vessel_name, teu, quantity, quantity_unit, weight, containers, containers.id, voyage, place_of_receipt
- **Mexico import, raw (much richer than US):** declaration_number, export_date, company and supplier names and addresses, shipping_port, hs_code, hts_code, product_description, quantity, weight, unit_value, value_in_usd, customs_value, commercial_value, exchange_rate, transport_type, brand, variety, incoterm, custom_broker_code, custom_regime_code, rfc_number, customs_office_code, customs_office_name, freight_mxn, insurance_mxn, packaging_mxn, total_costs_mxn and others
- **Liquidation, raw:** ior, company_basename, consignee_name, notify_party_name, posted_date, liquidation_date, liquidation_status, basis, liquidation_result, entry_number, port_code, entry_date, entry_type, team
- **Examples of derived US fields:** cleaned names, geocodes, websites, phone numbers and emails (extracted from address fields and email domains), shipment counts, TEU totals, forced-labour (UFLPA) flags, carrier diversity.
- company_manifest_confidentiality is a guess: "based on our algorithm that detects large shipment drops over two-year periods".
- hs_code is labelled raw. Other vendors say US HS codes are inferred from the description, so this conflict stays open.

### Dollar values
Source: https://www.importyeti.com/faqs/why-do-some-sites-show-a-value-on-every-shipment-and-are-those-values-real
- Declared value appears only for qualifying CIF shipments, "12.36% of our dataset". Everything else is left blank.
- On rivals that show a value for every US shipment: "They're making up numbers." This is a competitor's claim, but it matches PIERS's and Datamyne's own descriptions in global_platforms.md of values being estimated.

### Price and reuse
- Free: US imports only, no export. Supply Chain Pro: $50/month billed annually ($600 per user), or $130 for 30 days. Enterprise from $1,000 per organisation per month. (https://www.importyeti.com/pricing/supply-chain)
- Logistics Pro: $100 per user per month. (https://www.importyeti.com/pricing/logistics)
- API is credit-based and separate from Pro.
- **Resale:** records bought through a paid plan or the API are "yours to keep, use, share, publish, combine with your own data, or resell". Free-tier data is excluded. (https://www.importyeti.com/faqs/can-i-resell-the-data-purchased-from-importyeti) The linked Data Use Policy was not read.

## Government files downloaded and checked (26 Dec 2026)

### UK: HMRC importer details
Source: https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/ and its archive page, which goes back to 2016.
- The October 2026 file has 117,876 lines and 495,085 valid 8-digit codes. Columns: month, line number, name, five address lines, postcode, up to 50 codes. No value, origin or supplier.
- In the ten files for January to October 2026, about 51,700 of 251,669 importers (21%) have HMRC's own office (Ruby House) as their address. They are probably based abroad (inference).
- Reuse: "Most content on UK Trade Info is subject to Crown copyright protection and is published under the Open Government Licence". (https://www.uktradeinfo.com/terms-and-conditions/)

### Peru: SUNAT weekly import files
Source: http://www.aduanet.gob.pe/aduanas/informae/presentacion_bases_web.htm
- Ten weeks were online, 12 October to 20 December 2026. The page says files are posted every 7 days and stay for two months.
- Main file (MA), week of 14 to 20 December: 337,368 customs lines. Importer name and tax number, 10-digit code, descriptions, origin, value, freight, insurance, weight.
- 6,285 of those lines hide the importer, marked "No Disponible - Ley 29733" (Peru's data protection law).
- **Correction:** the second file (MB) has a supplier column, but every row in both weeks checked says "No Disponible" (350,958 and 359,849 rows). This overrides the GitHub source in government_shipment_sources.md. MB does carry brand, model and unit price.
- In the same week 540 named companies imported goods of Indian origin.
- No reuse licence is stated. The page cites transparency law 27806. The linked field guide (estructura_bases.xls) returned 404.

### Colombia: DIAN monthly import files
Source: https://www.dian.gov.co/dian/cifras/Paginas/Bases-Estadisticas-de-Comercio-Exterior-Importaciones-y-Exportaciones.aspx (311 monthly files, 2001 to October 2026)
- October 2026: 366,981 rows by 163 columns. September 2026: 371,689 rows. Row counts, FOB value and net weight match DIAN's own control totals for both months exactly.
- The foreign supplier is named (NOMBRE_EXPORTADOR), with address, country and email. 33,016 different supplier names in October. Of the Latin American files checked, this is the only one that does so.
- Importer name, tax number, address and phone. Private individuals appear only as "PERSONA NATURAL" with tax number 0 (4,244 rows in October).
- The goods description is cut at 120 characters and usually opens with order and invoice numbers. About 1 row in 8 names the goods.
- DIAN instruction IN-IIT-0291 says a court decision of 19 September 2022 ordered it to stop hiding companies' names, tax numbers, phones, emails and addresses.
- Reuse wording on the page: "dichas bases no podrán ser comercializadas, adulteradas o utilizadas total o parcialmente con fines contrarios a la Ley". Ambiguous on resale.

### Argentina: ARCA monthly import files
Source: https://www.arca.gob.ar/operadoresComercioExterior/informacionAgregada/informacion-agregada.asp (February 2017 to November 2026)
- November 2026: 5.2 GB of text, 7.4 million lines, but only 511,099 import items. **Each item is repeated once per tax charged, in scattered places.** Adding up every line gives $70.7 billion; counting each item once gives $6.27 billion.
- For 55,558 of 55,651 US-dollar declarations, the item values add up to the declared total within 1%, which confirms that reading of the columns.
- Importer name only, cut at 30 characters, no tax number. Private individuals are named. No goods description, weight or supplier.
- No reuse licence found.

### Checked without success
- Uruguay: customs' own guide describes daily files on ftp.aduanas.gub.uy that name the importer or exporter. FTP cannot be used from the container, so no file was read.
- Ecuador: datosabiertos.gob.ec refused the request (firewall page). Paraguay: www.datos.gov.py showed a maintenance page.
