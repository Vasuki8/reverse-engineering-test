# Official aggregate trade statistics sources, and the platforms built on them

**Status date:** 25 December 2026.

**How this was researched (read before citing):**
- WebFetch could not reach `uncomtrade.org` or `wits.worldbank.org`: this container's network settings do not allow those hosts. I made no attempt to get round this and stopped fetching statistics sites directly.
- Only ONE page was read in full: the UN Comtrade Python client README on GitHub. Everything else comes from **web-search extracts of the cited pages**, mostly restricted to official domains. Treat quoted limits, prices and licence wording as "seen in a search extract, page not read in full".
- `†` = the search extract gave the fact but did not tie it to one exact URL; the link is my best match among the pages returned.
- Labels: **[O]** official source · **[I]** independently documented · **[V]** vendor claim · **[INF]** my inference.

---

## 1. What does each official source provide, on what terms? (UN Comtrade, ITC, WITS, US, EU, India, China, Brazil, UK, Japan, Korea)

### Takeaway
Product-by-country trade values are available free from every source checked, often monthly and at 8–10 digit national tariff level. The real constraints are reuse rights (UN Comtrade, ITC Trade Map and India's DGCIS restrict redistribution; Eurostat, UK, Korea and CEPII BACI are open), and the absence of company names.

### Cited Findings

#### Comparison table (details, conflicts and links follow)

| Source | Provider / origin | Finest detail | Monthly? | History | Typical lag | API and limits | Cost | Reuse |
|---|---|---|---|---|---|---|---|---|
| UN Comtrade | UNSD; national statistics submitted by ~200 countries/areas | HS6 (some tariff-line) x partner | Yes, goods | Annual 1962; monthly ~2010 | Not established | Free key: 500 calls/day, 100k records/call; no-key preview 500 records | Free; Premium $2,000–12,000/yr (2022-era price page) | Restricted: licence needed at 100k+ records |
| ITC Trade Map | ITC; Comtrade + national sources + mirror | Tariff line x partner | Yes (listed as a paid feature for some users) | Not established | 3–4 months average | None found | Free in developing countries and EU; otherwise limited free, $900/yr | Redistribution prohibited |
| ITC Market Access Map | ITC; national tariff authorities, WTO | Tariffs, trade remedies, NTMs (not trade flows) | n/a (yearly updates) | Not established | n/a | Bulk download; no API found | As Trade Map | As Trade Map |
| World Bank WITS | Comtrade + UNCTAD TRAINS + WTO | HS6 x partner, plus tariffs | No evidence of monthly | Follows Comtrade | Follows Comtrade | 100k records/query (older pages say 50k); a trade-stats API exists | Free, registration | Comtrade rules follow the data |
| US Census API | US Census / customs filings | HS10 by district; HS6 by port | Yes | 2010+; HS-by-port 2013+ | 34–36 days | Free key above 500 queries/day per IP | Free | Terms not read |
| USA Trade Online | US Census | HS10 district; HS6 port; HS6 state | Yes | Annual 1992+; monthly 2002/2003+ | As above | Web tool, account | Free (older pages say subscription) | Terms not read |
| USITC DataWeb | USITC, from Census | HTS-10 | Yes | 1989+ | Oct 2026 data visible Dec 2026 | Account + key (6-month life); Excel max 300k rows | No charge found, not confirmed | Terms not read |
| Eurostat Comext | Eurostat, from member states | CN8 x partner (282 partner codes) | Yes | Jan 1988+ | ~40 days extra-EU, ~70 intra-EU | Comext API (filter required) + monthly bulk CSV | Free | Open, commercial allowed with attribution |
| India DGCIS / TradeStat | DGCIS customs returns | HS8 x country; port via DGCIS | Yes | DGCIS 2000+; MEIDB Jan 2018+; EIDB 2017-18+ | ~45 days (TIA) | No public API found | TradeStat free; DGCIS Rs 1/record | Restricted: written permission |
| China GACC | China Customs | HS8 x partner x trade mode x province | Yes | Online service since Nov 2018 (data start not established) | ~18th of next month (inferred) | No API found; free requests by email | Free | Not established |
| Brazil Comex Stat | MDIC/Secex | NCM 8-digit x country x state x transport x customs unit | Yes | 1997+ (1989–96 on older codes) | First days of next month | API + bulk CSV | Free, no registration | Not established |
| UK uktradeinfo | HMRC | CN8 x country, plus trader names | Yes | Not established | October 2026 release exists | OData API + bulk files; limits not found | Free | Open Government Licence v3.0 |
| Japan | Ministry of Finance / e-Stat | 9-digit x country x customs office | Yes | Not established | ~25–30 days | e-Stat API, 100k records/request | No charge found, not confirmed | e-Stat permits commercial use; customs terms unread |
| Korea | Korea Customs Service | HS10 x country | Yes | Not established | ~15th of next month | data.go.kr open API | Free | "No restriction" |

Table cells not backed by a search extract, stated from general knowledge and to be checked: Eurostat's finest level being CN8, NCM being an 8-digit code, WITS working at HS6, and TradeStat being free to use. Lags marked "~" for China and Japan are inferred from release dates cited below.

#### UN Comtrade
- [O] A free registered account gives data preview, 100K records per download call and up to 500 API calls/day — [UN Comtrade subscriptions](https://uncomtrade.org/docs/subscriptions/)† ; [older official wiki](https://comtradewiki.azurewebsites.net/?p=78)†
- [O] The preview is capped at 500 records and one period and product per call — [UN Comtrade Subscriptions page](https://comtradeplus.un.org/Subscriptions)†
- [O] Read in full: preview functions need no key; bulk files, async jobs, trade balance, bilateral (reported plus mirror) data and unit values need a subscription key; "`maxRecords` requests a maximum, not a complete dataset" — [comtradeapicall README](https://github.com/uncomtrade/comtradeapicall)
- [O] Premium Individual: 5,000 calls/day, 250,000 records/call, 5 calls/second, bulk API, async up to 2.5 million records. Premium Institutional: unlimited calls/day. "Pro 1" is not-for-profit/academic, "Pro 2" is for-profit — [UN Comtrade Subscriptions page](https://comtradeplus.un.org/Subscriptions)†
- [O] Prices: $2,000 (Premium Individual), $6,000 (Pro 1), $12,000 (Pro 2) per year. The page describes a price structure that began 1 October 2022, so **2026 prices are unconfirmed** — [UN Shop databases](https://shop.un.org/databases)
- [O] Premium trial: 15 business days — [Premium trial](https://uncomtrade.org/docs/premium-trial-subscription/)
- [O] Coverage: "almost 200 countries/areas"; annual goods data from 1962, monthly from 2010; processed annual data is at HS6; UNSD converts to USD and estimates missing quantities (2017 presentation) — [UNSD data processing](https://unstats.un.org/unsd/trade/events/2017/comtrade-data-fair/presentations/IMTS%20Trade%20Data%20Processing-22Sep17.pdf)
- [O] Some countries report tariff-line data finer than six digits — [UN Comtrade query guide](https://uncomtrade.org/docs/data/)†
- **Re-dissemination** (the point that matters most for anyone building a product):
  - [O] Internal use, including research, modelling and AI, needs no permission or fee; sharing outside the institution is re-dissemination — [Policy on use](https://uncomtrade.org/docs/policy-on-use-and-re-dissemination/)† ; [FAQ](https://uncomtrade.org/docs/faqs-on-use-and-re-dissemination/)†
  - [O] A database of fewer than 100,000 records in total may be re-disseminated, even commercially, without a licence; at 100,000 or more a distribution licence is required, with a fee based on volume and audience. Commercial APIs do not qualify for the exemption — [Re-dissemination of data](https://uncomtrade.org/docs/re-dissemination-of-data/)
  - [O] Substantially transformed output is not charged, but reformatting, renaming, sorting, filtering, pivoting or rounding does not count as transformation — [Re-dissemination of data](https://uncomtrade.org/docs/re-dissemination-of-data/)
  - **Conflict:** the older policy page and FAQ say a premium subscription is required to re-disseminate; the "Re-dissemination of data" page says it is not. A [2009 UN newsletter](https://unstats.un.org/unsd/trade/ITSB-newsletter%20March09.pdf)† used a 1,000-record threshold. Confirm with subscriptions@un.org — [Policy](https://uncomtrade.org/docs/policy-on-use-and-re-dissemination/) vs [Re-dissemination of data](https://uncomtrade.org/docs/re-dissemination-of-data/)

#### ITC Trade Map
- [O] Trade data comes from UN Comtrade and national providers; company data comes from Kompass and Dun & Bradstreet — [Trade Map data sources](https://trademap.org/(X(1)S(ibty23uxvmjuy2z2hdq4ot55))/stDataSources.aspx)† ; [Trade Map FAQ](https://www.trademap.org/stFAQ.aspx)†
- [O] Covers 220 countries and territories and 5,300 HS products (a newer page says over 230 economies), down to tariff line, monthly, quarterly and yearly — [ITC Trade Map](https://www.intracen.org/resources/tools/trade-map)†
- [O] Average gap between the month received and the actual month is 3–4 months; reported plus mirror data cover 97% of world trade; direct and mirror statistics of one country should never be added together — [Trade Map FAQ](https://www.trademap.org/stFAQ.aspx)†
- [O] ITC launched Trade Map 3.0 on 30 April 2026 — [ITC news](https://www.intracen.org/news-and-events/news/itc-launches-trade-map-30-to-help-businesses-policymakers-navigate-global). The old version is being phased out from 1 November 2026 — [beta page](https://beta.trademap.org/en/beta)†. **Conflict:** another ITC page planned the official launch for July 2026.
- [O] Free tier listed as yearly data to HS6 and quarterly to HS4; monthly data is a Pro feature; the company directory is limited on the free tier, full access is an add-on. Pro features stayed free during the beta — [ITC account plans](https://account.marketanalysis.intracen.org/plans)†
- [O] Full access is free in developing countries, and for EU users until 30 November 2028; developed-country users get restricted free access, or US$900/year — [Options & Fees](https://mas-admintools.intracen.org/accounts/optionsfees.aspx)
- [O] Terms prohibit redistributing content or datasets to third parties, and using them to build another database, dashboard or commercial service, without prior written permission. Limited quotation with attribution is allowed — [ITC terms](https://account.marketanalysis.intracen.org/en/pricing/terms-and-conditions/terms)

#### ITC Market Access Map
- [O] Holds tariffs (MFN, preferential, bound), trade remedies and non-tariff measures, **not trade flows**. Tariffs come from national focal points; bound rates from the WTO; NTMs are collected with UNCTAD and the World Bank; updates are generally yearly per country — [Market Access Map FAQ](https://www.macmap.org/en/resources/faq)
- [O] Bulk downloads are offered — [Market Access Map](https://www.macmap.org/). **Conflict:** ITC pages give tariff coverage as "more than 200" and as 187 countries.

#### World Bank WITS
- [O] A front end over other bodies' databases. UNCTAD TRAINS is free and unlimited after registration; WTO IDB/CTS access is restricted — [WITS databases and access](https://wits.worldbank.org/WITS/wits/WITSHELP/Content/Basics/A4.Databases_Principles.htm)†
- [O] Comtrade data in WITS: up to 100,000 records per query per the December 2025 manual; **older WITS pages say 50,000** — [WITS User Manual v2.1](https://wits.worldbank.org/data/public/WITS_User_Manual.pdf)
- [O] WITS Trade Stats aggregates Comtrade and TRAINS; its listing includes a trade data API — [World Bank Data Catalog](https://datacatalog.worldbank.org/search/dataset/0039685/world-integrated-trade-solution-trade-stats)

#### United States
- [O] Census API: separate monthly import and export series by HS, district and port, "monthly 2010–present" — [Census developer page](https://www.census.gov/data/developers/data-sets/international-trade.html). HS-by-port is available from 2013 — [Census HS data](https://www.census.gov/foreign-trade/statistics/historical/hs.html)
- [O] To avoid disclosure, port data stops at HS6; district data goes to HS10 — [Census API guide](https://www.census.gov/foreign-trade/reference/guides/Guide_to_International_Trade_Datasets.pdf)
- [O] A free key is needed only above 500 queries per IP address per day — [Census API User Guide 2025](https://www2.census.gov/api-documentation/api-user-guide.pdf)
- [O] USA Trade Online: district data at HS10 (annual 1992+, monthly 2002 or 2003+, sources differ); port data HS6 (monthly 2003+); state exports HS6 (monthly 2002+) — [Census HS data](https://www.census.gov/foreign-trade/statistics/historical/hs.html)† ; [available data table](https://www.census.gov/foreign-trade/reference/products/UTOAvailableData.pdf)†
- [O] USA Trade Online is "free for you to use" (2017), though older catalogue pages still call it a subscription — [Census blog](https://www.census.gov/newsroom/blogs/global-reach/2017/06/accessing_usa_trade.html)
- [O] Lag: advance goods report 24–26 days after month end; full FT-900 report 34–36 days. October 2026 data came out 8 December 2026. Annual revisions come each June — [FT-900](https://www.census.gov/foreign-trade/Press-Release/current_press_release/ft900.pdf)† ; [schedule](https://www.census.gov/foreign-trade/schedule.html)
- [O] USITC DataWeb: all trade data are compiled from Census data — [About DataWeb](https://www.usitc.gov/applications/dataweb/about). The query form runs from January 1989 to October 2026 — [DataWeb query](https://dataweb.usitc.gov/trade/search/Import/HTS)
- [O] DataWeb API needs an account and a key valid six months, and supports HTS-10 — [DataWeb API guide](https://www.usitc.gov/applications/dataweb/api/dataweb_query_api.html). Excel downloads stop at 300,000 rows — [USITC FAQ](https://www.usitc.gov/faq_subsection/querying_and_downloading_data)

#### European Union (Eurostat Comext)
- [O] Dataset DS-045409 has 282 partner positions and 468 time positions (36 years, 432 months). It must be filtered; large requests are forced to run asynchronously; Eurostat advises one request at a time — [Comext API guidelines](https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-detailed-guidelines/prefixed-datasets)†
- [O] Bulk CSV files, monthly and annual, from January 1988, refreshed monthly — [Eurostat bulk download](https://ec.europa.eu/eurostat/web/user-guides/data-browser/download-data/bulk-download)†
- [O] Member states must send detailed data within 40 days (extra-EU) and 70 days (intra-EU); headline balances appear around day 46. The pages carrying these figures are several years old — [Eurostat metadata](https://ec.europa.eu/eurostat/cache/metadata/en/ext_go_agg_esms.htm)
- [O] Commercial and non-commercial reuse is authorised with acknowledgement. Exceptions include third-party data and Swiss and Liechtenstein trade data, which may not be reused commercially — [Eurostat copyright notice](https://ec.europa.eu/eurostat/help/copyright-notice)
- [O] Intra-EU trade is survey-based above thresholds (at least 97% of exports and 93% of imports by value in the reports seen); the rest is estimated — [2010–11 quality report](https://ec.europa.eu/eurostat/documents/3888793/6182577/KS-TC-14-009-EN-N.pdf)†

#### India
- [O] **TradeStat** (Department of Commerce; source DGCI&S Kolkata): annual EIDB 2017-18 to 2025-26; monthly MEIDB January 2018 to October 2026 — [EIDB](https://tradestat.commerce.gov.in/eidb/commodity_wise_export) ; [MEIDB](https://tradestat.commerce.gov.in/meidb/commoditywise_export). A further monthly commodity x country section (FTSPCC) starts January 2010 — [FTSPCC](https://tradestat.commerce.gov.in/ftspcc/export_commodity_wise)
- [O] Quantity units exist only at 8-digit level, and users are told to verify against DGCI&S publications — [MEIDB help](https://tradestat.commerce.gov.in/meidb/help)
- [O] **DGCIS data portal (FTDDP):** data from 2000, HS 2/4/6/8, by commodity, country and **port**; guest login; Rs 1.00 per record, service charge currently free, gateway charges and tax extra — [FTDDP User Manual](https://ftddp.dgciskol.gov.in/dgcis/resources/FTDDP_User_Manual.pdf). An undated FAQ says subscriptions have stopped and users should log in as guests — [DGCIS FAQ](https://dgciskol.gov.in/Writereaddata/Downloads/FAQ.pdf)
- [O] **Trade Intelligence and Analytics (TIA) portal**, launched November 2025 per [Business Standard](https://www.business-standard.com/economy/news/trade-intelligence-analytics-portal-launch-piyush-goyal-125111801267_1.html) [I]: DGCIS data from 2016, 217+ countries, updated 45 days after month end; advanced tools are for government bodies only — [TIA FAQ](https://trade-analytics.commerce.gov.in/public/de/quickfiles/FAQs_Final_Public_page.pdf). HS8 extraction to Excel is offered — same FAQ†
- [O] **DGCIS does not disseminate transaction-level or company/IEC/exporter/importer-wise data**; it publishes only monthly aggregates by commodity, country and port. Redistribution beyond small non-commercial extracts needs prior permission — [TIA Metadata](https://trade-analytics.commerce.gov.in/public/de/quickfiles/Metadata_Final_TIA.pdf)
- [O] Use in analytics or visualisation tools needs written permission and may attract a royalty, waived up to 1,000 records — [DGCIS dissemination policy](https://www.dgciskol.gov.in/Writereaddata/Downloads/Data_dissemination_policy1.pdf)†
- [O] **NIRYAT** (launched 23 June 2022) tracks exports against targets for 200 countries/territories and 31 commodity groups; government and export-promotion users log in with credentials. It is a monitoring dashboard, not an open data source — [Lok Sabha reply 3642](https://www.commerce.gov.in/wp-content/uploads/2024/12/Reply-of-LS-USQ-No.-3642-English.pdf)
- [O] **Trade Connect** (trade.gov.in, DGFT) is an information and services hub (tariffs, trade agreements, events, links to missions). No downloadable trade statistics were found — [PIB release](https://pib.gov.in/PressReleasePage.aspx?PRID=2053748)†
- [I] **Known data error:** in January 2025 India cut April–November 2024 gold imports by $11.7bn (to $37.39bn from $49.08bn) after a system migration double-counted goods entering special economic zones and then the domestic market — [Business Standard](https://business-standard.com/economy/news/govt-revises-downwards-gold-silver-import-data-from-april-to-november-125010901100_1.html)† ; [BNN Bloomberg](https://bnnbloomberg.ca/business/international/2025/01/09/india-revises-trade-data-after-error-calculating-gold-imports)†

#### China (GACC)
- [O] Since 1 November 2018 the public can query online by commodity, origin/destination country, customs trade mode, and province of the consignor/consignee's registration — [GACC Announcement 156 of 2018](https://www.gov.cn/zhengce/zhengceku/2018-12/31/content_5446746.htm). Codes can be grouped at 2, 4, 6 or 8 digits — [National Bureau of Statistics note](https://www.stats.gov.cn/zs/tjws/zytjzbqs/zckze/202501/t20250121_1958385.html)†
- [O] Custom extracts are **free** by email. Requests may be refused above five grouping fields, above 50MB, or above 500 eight-digit codes — [GACC service guide](http://www.customs.gov.cn/customs/302249/zfxxgk/2799825/302274/tjfwzn/2319672/index.html)†
- [O] Statistics involving state or commercial secrets may not be published or supplied — [GACC Order 242](https://www.gov.cn/gongbao/content/2018/content_5335387.htm)
- [O] The 2026 release calendar was issued as Announcement 240 of 2025 — [MOFCOM copy](https://www.mofcom.gov.cn/zcfb/zgdwjjmywg/art/2026/art_f1be0183462142a28dbd9fd727220e3e.html). June 2025 tables were dated 18 July 2025 — [GACC statistics index](http://www.customs.gov.cn/customs/302249/zfxxgk/2799825/302274/index.html)†

#### Brazil (Comex Stat)
- [O] Bulk CSVs: monthly by NCM code, country, state, transport mode, customs unit (URF), kilograms and FOB value; a second file is by municipality at HS4 — [MDIC open data](https://www.gov.br/mdic/pt-br/assuntos/comercio-exterior/estatisticas/base-de-dados-bruta)
- [O] API covers monthly data from 1997 with the same time and row limits as the website; MDIC points large users to the CSVs — [Comex Stat API](https://api-comexstat.mdic.gov.br/docs#/)
- [O] Free, no registration — [gov.br service page](https://www.gov.br/pt-br/servicos/consultar-estatisticas-oficiais-do-comercio-exterior-de-bens-brasileiro)
- [O] Consolidated data is released at a monthly press conference (July 2026: moved from the 6th to the 3rd), with preliminary weekly figures; earlier months in the year are revised each time — [2026 calendar](https://balanca.economia.gov.br/balanca/cronograma/pg_cronograma.html)†

#### United Kingdom (HMRC uktradeinfo)
- [O] OData API covering imports, exports, traders and commodities at CN8 and HS2/4/6 — [uktradeinfo API](https://www.uktradeinfo.com/api-documentation)
- [O] Monthly bulk files of trade data plus importer and exporter details — [Latest bulk data sets](https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/)
- [O] Site content is under the Open Government Licence v3.0 unless stated otherwise — [uktradeinfo](https://www.uktradeinfo.com/)
- [O] Consignments under £873 are grouped under one special code (99500000) rather than classified — [uktradeinfo help](https://www.uktradeinfo.com/trade-data/help-with-using-our-data/)†

#### Japan
- [O] The 9-digit code is HS6 plus three domestic digits; downloads include commodity by country and commodity by customs office by country — [Japan Customs downloads](https://www.customs.go.jp/toukei/info/tsdl_e.htm)
- [O] November 2026 detailed data was scheduled for 25 December 2026; import "detailed" figures follow the 9-digit provisional by a month — [release calendar](https://www.customs.go.jp/toukei/calendar/calend_e.htm) ; [glossary](https://www.customs.go.jp/toukei/sankou/howto/yougo_e.htm)
- [O] The e-Stat API returns up to 100,000 records per request with paging, needs an application ID, and allows three IDs — [e-Stat API FAQ](https://www.e-stat.go.jp/api/en/api-dev/faq)
- [O] e-Stat terms permit commercial use — [e-Stat terms](https://www.e-stat.go.jp/en/terms-of-use). Data on the customs site follows a separate customs terms page that I did not see — [Japan Customs FAQ](https://www.customs.go.jp/toukei/sankou/howto/faq.htm)

#### Korea
- [O] Item-by-country data at HS 2/4/6/10, net weight and USD, updated around the 15th for the previous month; the open API is free with "no restriction" on use — [data.go.kr 15100475](https://www.data.go.kr/data/15100475/openapi.do)
- [O] A sister dataset lists a traffic allowance of 100,000 and lets approved users apply for more — [data.go.kr 15102108](https://www.data.go.kr/en/data/15102108/openapi.do)
- [O] Another covers HS trade by province and city — [data.go.kr 15101641](https://www.data.go.kr/en/data/15101641/openapi.do)

### Inferences
- [INF] **Free and official is enough** for market sizing, partner shares, unit values and trends. For the US, EU, UK, Japan, Korea, Brazil, China and India the national source gives finer codes and fresher data than Comtrade.
- [INF] **Best free sources to build a product on:** Eurostat, UK, Korea and BACI (open terms seen). US federal data is generally unrestricted, but I did not read its terms.
- [INF] **Do not build on without permission:** Trade Map, DGCIS, and Comtrade at 100,000+ records.
- [INF] Port or customs-office detail was found for the US (HS6), India (HS8, paid per record), Japan (9-digit) and Brazil (customs unit). China offers province, not port, in the fields seen.
- [INF] WITS adds tariffs and simulation, not new trade flows: its trade data is Comtrade.

### Gaps
- Pages that could not be fetched: `uncomtrade.org` (subscriptions, policy pages) and `wits.worldbank.org` (FAQ). Other sites were not tried directly.
- Not established: current 2026 Comtrade prices; Comtrade reporting lag; how many countries currently report monthly to Comtrade.
- Not established: rate limits for the uktradeinfo and Comex Stat APIs; Eurostat's numeric asynchronous threshold; the daily limit for Korean dataset 15100475.
- Not established: reuse terms for Comex Stat, GACC and TradeStat; Japan Customs' own terms; `tradedata.go.kr` and K-stat terms.
- Not established: whether GACC's online query needs registration or caps rows. A third-party extract suggested figures, but they belonged to an unrelated site and are excluded.

---

## 2. What is "mirror data", and what are its known errors?

### Takeaway
Mirror data means using partner countries' reports to stand in for a country's own figures: A's exports to B estimated from B's reported imports from A. It fills gaps but does not match exactly, and the OECD finds re-exports distort it more than freight and insurance do.

### Cited Findings
- [O] ITC: mirror data are the bilateral flows reported by a country's trade partners, used when the country itself does not report — [Trade Map FAQ](https://www.trademap.org/stFAQ.aspx)†
- [O] UNSD names three main causes of mismatch: different partner attribution for imports and exports, CIF-type import values against FOB-type export values, and different trade systems — [UN Comtrade: Bilateral asymmetries](https://uncomtrade.org/docs/bilateral-asymmetries/)
- [O] **CIF versus FOB:** imports usually include freight and insurance, exports do not. The OECD puts the margin at about 5% of import value on average, so it explains little of the gap — [OECD BIMTS paper](https://www.oecd.org/content/dam/oecd/en/publications/reports/2025/04/the-oecd-balanced-international-merchandise-trade-dataset-bimts_a521edbf/07518168-en.pdf). **Differs from** ITC's older rule of thumb of about 10% — [Trade Map User Guide](https://www.intracen.org/file/trademap-userguide-enpdf)
- [O] **Partner attribution:** imports are recorded by country of origin, exports by last known destination, which the exporter may not know at shipment — [UN Comtrade: Bilateral asymmetries](https://uncomtrade.org/docs/bilateral-asymmetries/)†
- [O] **Re-exports:** identified re-exports rose from about 1.5% of world goods exports in 1995 to 4.0% in 2024 (about USD 905bn) — [OECD, January 2026](https://www.oecd.org/en/blogs/2026/01/the-re-export-puzzle-how-the-oecd-addresses-the-largest-source-of-distortion-in-merchandise-trade-statistics.html). The effect is strongest at hubs such as Hong Kong, Singapore and the Netherlands — [OECD BIMTS paper](https://www.oecd.org/content/dam/oecd/en/publications/reports/2025/04/the-oecd-balanced-international-merchandise-trade-dataset-bimts_a521edbf/07518168-en.pdf)
- [O] **Timing:** A may record an export in one period and B the import in a later one — [UN Comtrade: exports vs partner imports](https://uncomtrade.org/docs/exports-of-a-country-not-coincide-with-imports-of-its-partner/)†
- [O] **Confidentiality:** one partner suppressing a flow also causes mismatches — [Eurostat metadata](https://ec.europa.eu/eurostat/cache/metadata/en/ext_go_agg_esms.htm)†
- [O] Other listed causes: customs regimes, product misclassification — [OECD BIMTS paper](https://www.oecd.org/content/dam/oecd/en/publications/reports/2025/04/the-oecd-balanced-international-merchandise-trade-dataset-bimts_a521edbf/07518168-en.pdf)†
- [O] The OECD publishes a balanced dataset (BIMTS) that corrects for these effects — [OECD Balanced Trade Statistics](https://www.oecd.org/en/data/datasets/oecd-balanced-trade-statistics.html)

### Inferences
- [INF] Official "mirror data" is country-level. When a shipment-data vendor uses the phrase for a country that publishes no company records (for example "China mirror data"), it normally means records assembled from *other* countries' import filings. That covers only partners whose records the vendor holds, so it is a different and less complete thing than statistical mirroring.
- [INF] Mirror data cannot recover trade between two non-reporting countries, because neither side has filed.

### Gaps
- No quantified estimate of the timing effect was found.
- The 2026 edition of the UN's trade statistics manual (IMTS 2026) appeared in results but was not read; it may restate this guidance — [IMTS 2026](https://unstats.un.org/UNSDWebsite/statcom/session_57/documents/BG-3h-1-International_Merchandise_Trade_Statistics_Concepts_and_Definitions-IMTS_2026-E.pdf).

---

## 3. Which commercial or derived platforms rest on these aggregates, and what do they add?

### Takeaway
Trade Data Monitor, Global Trade Tracker and S&P's Global Trade Atlas all say they collect published statistics from national customs and statistics offices. Their value is speed, one format and mirroring, not a secret source. CEPII BACI is free and open but annual and HS6 only.

### Cited Findings

| Platform | Built on | Coverage claimed | What it adds | Cost |
|---|---|---|---|---|
| Trade Data Monitor (TDM) | National customs and statistics offices | 110+, 115+ and 120+ countries (varies by page) | Daily revisions, one interface, unit conversion, mirror estimates | Not published |
| Global Trade Tracker (GTT, Zen Innovations) | Official source per country, sometimes several | Tariff level 100+ countries; monthly 130+ | Choice of source, mirroring of suppressed values, REST API | Not published |
| S&P Global Trade Atlas (GTA) | Customs agencies, Eurostat, Comtrade | Monthly for 101, 102, 120+ or 144 countries (varies by page) | Harmonised monthly data, re-export split, bulk API, forecasting add-on | Annual subscription, price not published |
| OEC | BACI + national offices + US bills of lading | 53 countries with current-year data | Visualisation, subnational data, US company records | $299 / $1,999 per month listed; another page lists weekly prices |
| CEPII BACI | UN Comtrade | 200+ countries, ~5,000 HS6 products | Reconciles both sides of each flow | Free |

- [V] TDM gathers monthly statistics "from customs agencies, statistics institutes" and other sources in more than 115 countries — [TDM products](https://tradedatamonitor.com/products/); its FAQ says over 120, revises data daily, and derives non-reporters' trade from partner data — [TDM FAQ](https://tradedatamonitor.com/faq/)
- [I] The US Commerce library gives 110+ countries — [Commerce Research Library](https://library.doc.gov/blog/Now-Available-Trade-Data-Monitor). The WTO publishes a TDM-sourced monthly dataset — [WTO](https://data.wto.org/en/dataset/montrdstat)†
- [V] GTT covers tariff-level flows for 100+ countries and monthly updates for 130 — [GTT features](https://www.globaltradetracker.com/gtt-all-features/). It uses only official sources and can estimate suppressed values by mirroring — [GTT FAQ](https://www.globaltradetracker.com/gtt/Frequently_Asked_Questions.pdf)
- [V] GTT lets users pick a source, e.g. `FR_customs` or `FR_eurostat`; its Comtrade source is yearly, about 80 countries, and **not in the regular subscription** — [GTT API manual](https://www.globaltradetracker.com/api/GTT-API-User-Manual.pdf)
- [V] GTA: monthly data for 144 countries and annual for close to 200, from official statistics — [S&P Marketplace](https://www.marketplace.spglobal.com/en/datasets/bilateral-trade-(242)). Other S&P pages say 101, 102 or 120+ monthly — [S&P GTA](https://spglobal.com/market-intelligence/en/solutions/products/maritime-global-trade-atlas)†
- [I] JETRO's May 2024 table of GTA sources lists customs agencies (China, Thailand, Taiwan), Eurostat (Germany, Italy) and **UN Comtrade for many smaller countries** — [JETRO](https://www.jetro.go.jp/ext_images/db_corner/GTA_202405r.pdf)
- [V] OEC: history from BACI, newer data from national offices, company records from US bills of lading — [OEC FAQ](https://oec.world/en/support/faq)†. Company data and bulk downloads need Premium — [OEC plans](https://oec.world/en/plans)†. Terms bar reselling or redistributing content — [OEC terms](https://oec.world/en/resources/terms)
- **Conflict (OEC price):** $299 and $1,999 per month on one page, $75 and $499 per week on another — [plans](https://oec.world/en/plans)† vs [subscription](https://oec.world/en/subscription)†
- [O] BACI removes estimated freight cost from import values, then averages the two reports weighted by each country's reliability — [CEPII working paper 2010-23](https://www.cepii.fr/pdf_pub/wp/2010/wp2010-23.pdf)
- [O] BACI is updated every January; the latest year is provisional; versions should not be mixed — [BACI FAQ](https://www.cepii.fr/DATA_DOWNLOAD/baci/doc/FAQ_BACI.html). The January 2026 release updated the Comtrade source and simplified the freight step — [release notes 202601](https://www.cepii.fr/DATA_DOWNLOAD/baci/doc/release_notes_202601.pdf). HS22 files cover 2022–2024 — [BACI page](https://www.cepii.fr/DATA_DOWNLOAD/baci/doc/baci_webpage.html)
- [O] BACI is under the Etalab Open Licence 2.0: any use with attribution — [CEPII BACI](https://www.cepii.fr/CEPII/en/bdd_modele/presentation.asp?id=37)

### Inferences
- [INF] A buyer needing five to ten major markets can reproduce the core of TDM, GTT or GTA from free national sources. The subscription buys coverage of 100+ countries, format harmonisation and revision tracking.
- [INF] BACI's open licence makes it the simplest route to redistributable global HS6 data, at the cost of annual frequency and a lag of a year or more. It does not itself address Comtrade's terms on raw records.
- [INF] The country-count spread within each vendor's own pages probably reflects page age; none should be quoted as current without checking.

### Gaps
- No published price was found for TDM, GTT or GTA.
- Whether TDM offers an API was not established.
- Whether GTT supports 8- or 10-digit codes for every monthly reporter was not established.

---

## 4. Which official sources include any company-level information?

### Takeaway
Of the sources checked, only the UK publishes a current official list of named importers and exporters by commodity. Brazil published annual company lists up to at least 2020. The US, India and China bar it by law or policy.

### Cited Findings

| Source | Company information? | What exactly |
|---|---|---|
| UK HMRC | **Yes, current** | Names and addresses, commodity, months traded |
| Brazil MDIC | **Yes, historic; current status unconfirmed** | Annual registers of exporting/importing legal entities, 1997 to 2020 |
| ITC Trade Map | Yes, but not customs-derived | Commercial directories (Kompass, Dun & Bradstreet) |
| India DGFT | Verification only | Check a known importer-exporter code |
| India DGCIS | No (stated policy) | Aggregates only |
| US Census | No (barred by law) | Aggregates only |
| China GACC | No (secrecy rules) | Aggregates only |
| Comtrade, WITS, Eurostat, Japan, Korea | None found | Aggregates only |

- [O] **UK:** monthly files hold names and addresses of UK importers and exporters trading with non-EU countries, and GB traders trading with EU countries. August 2026 files were 4.3MB (importers) and 2.1MB (exporters) — [Latest bulk data sets](https://www.uktradeinfo.com/trade-data/latest-bulk-data-sets/)
- [O] The UK search tool filters by commodity code, trader type, year, postcode and county, and shows the months traded — [How to find UK traders](https://www.uktradeinfo.com/find-uk-traders/how-to-use-our-tool-to-find-uk-traders/). The API has a `/Trader` endpoint — [API documentation](https://www.uktradeinfo.com/api-documentation)
- [O] **Brazil:** annual "Cadastro de empresas exportadoras/importadoras" files run from 1997 to a cumulative 2020 file, legal entities (CNPJ) only — [MDIC company lists](http://mdic.gov.br/index.php/comercio-exterior/drawback/9-assuntos/categ-comercio-exterior/884-empresas-brasileiras-exportadoras-e-importadoras)
- [O] Brazil refuses finer public breakdowns because they could reveal specific firms and breach fiscal secrecy — [CMRI Decision 472/2024](https://www.gov.br/casacivil/pt-br/assuntos/colegiados/comissao-mista-de-reavaliacao-de-informacoes-cmri/decisoes-de-recurso-de-4a-instancia/2024/decisao-472-2024-nup-52016-000081-2024-58.pdf)
- [O] **US:** Title 13 makes it illegal for Census to release data identifying the companies trading — [Census FAQ](https://www.census.gov/help/topics/faq.information-on-what-specific-companies-are-importing-and-exporting.html). Census may combine ports or omit weight or value to prevent disclosure — [port data documentation](https://www.census.gov/foreign-trade/reference/guides/methodology/usatradeonline-port-tech.html)†
- [O] **India:** no company, IEC, exporter or importer-wise data, and no shipping-bill or bill-of-entry data — [TIA Metadata](https://trade-analytics.commerce.gov.in/public/de/quickfiles/Metadata_Final_TIA.pdf)
- [I] India's DGFT "View Any IEC" needs the code plus the first letters of the firm name, so it verifies firms and cannot be used to find them (third-party guides) — [Amazon Seller blog](https://sell.amazon.in/grow-your-business/amazon-global-selling/blogs/iec-code-verification)†
- [O] **China:** statistics involving commercial secrets may not be published or supplied — [GACC Order 242](https://www.gov.cn/gongbao/content/2018/content_5335387.htm)
- [O] **Trade Map:** company records come from Kompass and Dun & Bradstreet; Kompass registration is voluntary, so coverage is not comprehensive — [Trade Map FAQ](https://www.trademap.org/stFAQ.aspx)†

### Inferences
- [INF] No vendor's Indian buyer–supplier records can come from DGCIS's published statistics. They must come from another channel, which DGCIS policy does not describe.
- [INF] US company names in commercial products come from customs manifests or bills of lading, not Census statistics.
- [INF] The UK lists show who trades a product and when, but the extracts mention no values, quantities, prices or overseas counterparties. They make a free prospect list, not a shipment database.
- [INF] Brazil's public trade files hold no company key, so the public company register cannot be joined to them to attribute shipments.

### Gaps
- Whether HMRC states explicitly that trade values are withheld from the trader lists was not confirmed.
- Whether Brazil still publishes a company list after 2020 was not confirmed.
- Company-level releases in Korea and Japan were not specifically found or ruled out.
- Countries outside this scope that publish shipment-level records (for example in Latin America) were not researched here.
