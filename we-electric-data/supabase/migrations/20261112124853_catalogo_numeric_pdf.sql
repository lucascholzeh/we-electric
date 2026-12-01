-- Numeric PDF policy. Installed migrations and historical requests stay immutable.
ALTER TABLE catalogo_ops.silver_reviews DROP CONSTRAINT silver_reviews_policy_version_check;
ALTER TABLE catalogo_ops.silver_reviews ADD CONSTRAINT silver_reviews_policy_version_check
 CHECK (policy_version IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1'));
ALTER TABLE catalogo_ops.silver_review_fields DROP CONSTRAINT silver_review_fields_domain_field_check;
ALTER TABLE catalogo_ops.silver_review_fields ADD CONSTRAINT silver_review_fields_domain_field_check
 CHECK (domain_field IN ('fuel_consumption','nmhc_emission','nmog_nox_emission','co_emission','nox_emission',
 'fossil_co2_emission','total_co2_emission','fossil_co2e_emission','equivalent_electric_consumption','energy_consumption','electric_range'));

-- Private canonicalization validates the exact approved descriptor, not client labels.
CREATE FUNCTION catalogo_ops.silver_canonical_json(value jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path='' AS $$
DECLARE result text;
BEGIN
 CASE jsonb_typeof(value)
 WHEN 'object' THEN SELECT '{'||coalesce(string_agg(to_jsonb(key)::text||':'||catalogo_ops.silver_canonical_json(v),',' ORDER BY key COLLATE "C"),'')||'}'
   INTO result FROM jsonb_each(value) AS x(key,v);
 WHEN 'array' THEN SELECT '['||coalesce(string_agg(catalogo_ops.silver_canonical_json(v),',' ORDER BY n),'')||']'
   INTO result FROM jsonb_array_elements(value) WITH ORDINALITY AS x(v,n);
 ELSE result:=value::text;
 END CASE;
 RETURN result;
END $$;
CREATE FUNCTION catalogo_ops.silver_numeric_layout(descriptor jsonb, layout_hash text, report jsonb, original bronze.artifacts)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE layout jsonb:=('{"inmetro-pdf-2026-33-v1":{"layoutId":"inmetro-pdf-2026-33-v1","sourceSha256":"43e928f89a526f7b59013faca3501b2b0716e5a8cdc2e097b8653638aa688ba0","rawSha256":"e5a3a9ee7c7915f40e00cc2cd2c423f48e358983abe54183389c948ada2d52ed","canonicalResultSha256":"e969d983514347a0c4906d67def5a6a4af698516b7d6fb42e07dd2a86babc9c9","originalArtifactId":"0d320780-3ac9-46ab-baef-617c6197b267","pageView":[0,0,841.8,595.2],"edition":{"value":"2026","page":1,"itemIndexes":[22,24]},"internalUpdate":{"value":"14/ago/26","page":1,"itemIndexes":[76,78]},"declaredTotal":{"value":976,"page":1,"itemIndexes":[177,179]},"observedRows":968,"totalStatus":"declared_total_differs_from_observed_text_rows","rowAnchorField":"brandLabel","crossCheckAnchorFields":["categoryLabel","modelLabel","propulsionLabel","fuelCode"],"rowTolerancePoints":{"text":1.4,"singleValue":0.5},"multilineFields":["versionLabel","engineLabel"],"bodyYBaselineRanges":[[213.71,459.76],[116.48,522.66],[156.68,517.62],[190.19,513.54],[123.8,517.98],[151.88,512.46],[173.15,516.06],[152.96,504.42],[108.68,508.74]],"expectedRowsPerPage":[76,127,111,99,116,109,104,105,121],"headerReferencePage":1,"headerFragmentOverrides":[{"page":3,"referenceItems":[187,188,189],"actualItems":[0],"str":"TransmissãoVelocidades(nº)"},{"page":3,"referenceItems":[191,192],"actualItems":[2],"str":"DireçãoAssistida"},{"page":3,"referenceItems":[194],"actualItems":[4],"str":"Combustível"},{"page":3,"referenceItems":[265,266],"actualItems":[75],"str":"Relativa na"},{"page":4,"referenceItems":[266,267],"actualItems":[79],"str":"na Categoria"},{"page":5,"referenceItems":[266,267],"actualItems":[79],"str":"na Categoria"},{"page":7,"referenceItems":[266,267],"actualItems":[79],"str":"na Categoria"}],"notes":[{"page":1,"itemIndexes":[5360,5361,5362],"meaning":"reference fuels: E22 gasoline and B7 diesel; preserve note, do not substitute retail fuels"}],"columns":[{"field":"categoryLabel","kind":"text","x":[165,204],"headerItems":[5326],"headerText":["Categoria"],"headerItemsByPage":[[5326],[8536],[7490],[6680],[7835],[7362],[7036],[7098],[8162]]},{"field":"brandLabel","kind":"text","x":[204,233],"headerItems":[5328],"headerText":["Marca"],"headerItemsByPage":[[5328],[8538],[7492],[6682],[7837],[7364],[7038],[7100],[8164]]},{"field":"modelLabel","kind":"text","x":[233,267],"headerItems":[5330],"headerText":["Modelo"],"headerItemsByPage":[[5330],[8540],[7494],[6684],[7839],[7366],[7040],[7102],[8166]]},{"field":"versionLabel","kind":"text","x":[267,299],"headerItems":[5332],"headerText":["Versão"],"headerItemsByPage":[[5332],[8542],[7496],[6686],[7841],[7368],[7042],[7104],[8168]]},{"field":"engineLabel","kind":"text","x":[299,312],"headerItems":[5334],"headerText":["Motor"],"headerItemsByPage":[[5334],[8544],[7498],[6688],[7843],[7370],[7044],[7106],[8170]]},{"field":"propulsionLabel","kind":"declared_label","x":[312,328],"headerItems":[5336,5337,5338,5339,5340,5341],"headerText":["Tipo de","Propulsão","Combustão","Híbrido","Plug-in","Elétrico"],"headerItemsByPage":[[5336,5337,5338,5339,5340,5341],[8546,8547,8548,8549,8550,8551],[7500,7501,7502,7503,7504,7505],[6690,6691,6692,6693,6694,6695],[7845,7846,7847,7848,7849,7850],[7372,7373,7374,7375,7376,7377],[7046,7047,7048,7049,7050,7051],[7108,7109,7110,7111,7112,7113],[8085,8086,8087,8088,8089,8090]]},{"field":"transmissionLabel","kind":"declared_code","x":[328,345],"headerItems":[187,188,189,5241,5242,5243,5244,5245,5246,5247,5248,5249,5250],"headerText":["Transmissão","Velocidades","(nº)","Manual","(M)","Automática","(A)","Automática Dupla","Embreagem (DCT)","Automatizada","(MTA)","Contínua","(CVT)"],"headerItemsByPage":[[187,188,189,5241,5242,5243,5244,5245,5246,5247,5248,5249,5250],[0,1,2,8454,8455,8456,8457,8458,8459,8460,8461,8462,8463],[0,7454,7455,7456,7457,7458,7459,7460,7461,7462,7463],[0,1,2,6618,6619,6620,6621,6622,6623,6624,6625,6626,6627],[0,1,2,7777,7778,7779,7780,7781,7782,7783,7784,7785,7786],[0,1,2,7299,7300,7301,7302,7303,7304,7305,7306,7307,7308],[0,1,2,6976,6977,6978,6979,6980,6981,6982,6983,6984,6985],[0,1,2,7031,7032,7033,7034,7035,7036,7037,7038,7039,7040],[0,1,2,8101,8102,8103,8104,8105,8106,8107,8108,8109,8110]]},{"field":"airConditioningCode","kind":"declared_code","x":[345,355],"headerItems":[5300,5301,198,199,200,201],"headerText":["Ar","Cond.","Sim","(S)","Não","(N)"],"headerItemsByPage":[[5300,5301,198,199,200,201],[8553,8554,11,12,13,14],[7507,7508,8,9,10,11],[6697,6698,11,12,13,14],[7824,7825,11,12,13,14],[7379,7380,11,12,13,14],[7018,7019,11,12,13,14],[7115,7116,11,12,13,14],[8092,8093,11,12,13,14]]},{"field":"steeringCode","kind":"declared_code","x":[355,371],"headerItems":[191,192,5252,5253,5254,5255,5256,5257,5258,5259],"headerText":["Direção","Assistida","Hidráulica","(H)","Mecânica","(M)","Elétrica","(E)","Eletro-hidráulica","(E-H)"],"headerItemsByPage":[[191,192,5252,5253,5254,5255,5256,5257,5258,5259],[4,5,8465,8466,8467,8468,8469,8470,8471,8472],[2,7465,7466,7467,7468,7469,7470,7471,7472],[4,5,6629,6630,6631,6632,6633,6634,6635,6636],[4,5,7788,7789,7790,7791,7792,7793,7794,7795],[4,5,7310,7311,7312,7313,7314,7315,7316,7317],[4,5,6987,6988,6989,6990,6991,6992,6993,6994],[4,5,7042,7043,7044,7045,7046,7047,7048,7049],[4,5,8112,8113,8114,8115,8116,8117,8118,8119]]},{"field":"fuelCode","kind":"declared_code","x":[371,389],"headerItems":[194,5261,5262,5263,5264,5265,5266,5267,5268],"headerText":["Combustível","Etanol","(E)","Gasolina","(G)","Flex","(F)","Diesel","(D)"],"headerItemsByPage":[[194,5261,5262,5263,5264,5265,5266,5267,5268],[7,8474,8475,8476,8477,8478,8479,8480,8481],[4,7474,7475,7476,7477,7478,7479,7480,7481],[7,6638,6639,6640,6641,6642,6643,6644,6645],[7,7797,7798,7799,7800,7801,7802,7803,7804],[7,7319,7320,7321,7322,7323,7324,7325,7326],[7,6996,6997,6998,6999,7000,7001,7002,7003],[7,7051,7052,7053,7054,7055,7056,7057,7058],[7,8121,8122,8123,8124,8125,8126,8127,8128]]},{"field":"nmogNox","kind":"number","x":[389,403],"headerItems":[5274,5275],"unit":"mg/km","headerText":["NMOG+NOx","(mg/km)"],"headerItemsByPage":[[5274,5275],[8487,8488],[7487,7488],[6651,6652],[7810,7811],[7332,7333],[7009,7010],[7064,7065],[8134,8135]]},{"field":"co","kind":"number","x":[403,414],"headerItems":[5277,5278],"unit":"mg/km","headerText":["CO","(mg/km)"],"headerItemsByPage":[[5277,5278],[8490,8491],[7437,7438],[6654,6655],[7813,7814],[7335,7336],[7012,7013],[7067,7068],[8137,8138]]},{"field":"nox","kind":"number","x":[414,425],"headerItems":[5280,5281],"unit":"g/km","unitPolicy":"literal_header_no_plausibility_correction","headerText":["NOx","(g/km)"],"headerItemsByPage":[[5280,5281],[8493,8494],[7440,7441],[6598,6599],[7816,7817],[7338,7339],[7015,7016],[7084,7085],[8140,8141]]},{"field":"relativeReductionLabel","kind":"text","x":[425,436],"headerItems":[5283,5284,5285,5286],"headerText":["Redução","Relativa","ao","Limite"],"headerItemsByPage":[[5283,5284,5285,5286],[8496,8497,8498,8499],[7443,7444,7445,7446],[6601,6602,6603,6604],[7819,7820,7821,7822],[7286,7287,7288,7289],[7023,7024,7025,7026],[7087,7088,7089,7090],[8143,8144,8145,8146]]},{"field":"fossilCo2Ethanol","kind":"number","x":[436,444],"headerItems":[5314,203,204,206,207],"unit":"g/km","fuel":"ethanol","headerText":["Etanol","CO","2","fóssil","(g/km)"],"headerItemsByPage":[[5314,203,204,206,207],[8521,16,17,19,20],[7448,13,14,16,17],[6606,16,17,19,20],[7829,16,17,19,20],[7291,16,17,19,20],[7028,16,17,19,20],[7092,16,17,19,20],[8148,16,17,19,20]]},{"field":"totalCo2GasolineOrDiesel","kind":"number","x":[444,453],"headerItems":[5316,5317,5318,209,210,212,213],"unit":"g/km","fuelGroup":"gasoline_or_diesel","headerText":["Gasolina","ou","Diesel","CO","2","total","(g/km)"],"headerItemsByPage":[[5316,5317,5318,209,210,212,213],[8523,8524,8525,22,23,25,26],[7450,7451,7452,19,20,22,23],[6608,6609,6610,22,23,25,26],[7831,7832,7833,22,23,25,26],[7293,7294,7295,22,23,25,26],[7030,7031,7032,22,23,25,26],[7094,7095,7096,22,23,25,26],[8150,8151,8152,22,23,25,26]]},{"field":"fossilCo2GasolineOrDiesel","kind":"number","x":[453,463],"headerItems":[5316,5317,5318,215,216,218,219],"unit":"g/km","fuelGroup":"gasoline_or_diesel","headerText":["Gasolina","ou","Diesel","CO","2","fóssil","(g/km)"],"headerItemsByPage":[[5316,5317,5318,215,216,218,219],[8523,8524,8525,28,29,31,32],[7450,7451,7452,25,26,28,29],[6608,6609,6610,28,29,31,32],[7831,7832,7833,28,29,31,32],[7293,7294,7295,28,29,31,32],[7030,7031,7032,28,29,31,32],[7094,7095,7096,28,29,31,32],[8150,8151,8152,28,29,31,32]]},{"field":"fossilCo2eVehp","kind":"number","x":[463,472],"headerItems":[196,221,222,223],"unit":"g/km","applicabilityLabel":"VEHP","headerText":["VEHP","CO2e","fóssil","(g/km)"],"headerItemsByPage":[[196,221,222,223],[9,34,35,36],[6,31,32,33],[9,34,35,36],[9,34,35,36],[9,34,35,36],[9,34,35,36],[9,34,35,36],[9,34,35,36]]},{"field":"ethanolCity","kind":"number","x":[472,482],"headerItems":[5320,225,226],"unit":"km/l","fuel":"ethanol","scenario":"city","headerText":["Etanol","Cidade","(km/l)"],"headerItemsByPage":[[5320,225,226],[8527,38,39],[7435,35,36],[6612,38,39],[7766,38,39],[7297,38,39],[7034,38,39],[7016,38,39],[8070,38,39]]},{"field":"ethanolHighway","kind":"number","x":[482,492],"headerItems":[5320,228,229],"unit":"km/l","fuel":"ethanol","scenario":"highway","headerText":["Etanol","Estrada","(km/l)"],"headerItemsByPage":[[5320,228,229],[8527,41,42],[7435,38,39],[6612,41,42],[7766,41,42],[7297,41,42],[7034,41,42],[7016,41,42],[8070,41,42]]},{"field":"ethanolCombined","kind":"number","x":[492,506],"headerItems":[5320,231,232],"unit":"km/l","fuel":"ethanol","scenario":"combined","headerText":["Etanol","Combinado","(km/l)"],"headerItemsByPage":[[5320,231,232],[8527,44,45],[7435,41,42],[6612,44,45],[7766,44,45],[7297,44,45],[7034,44,45],[7016,44,45],[8070,44,45]]},{"field":"gasolineOrDieselCity","kind":"number","x":[506,516],"headerItems":[5322,5323,5324,234,235],"unit":"km/l","fuelGroup":"gasoline_or_diesel","scenario":"city","headerText":["Gasolina","ou","Diesel","Cidade","(km/l)"],"headerItemsByPage":[[5322,5323,5324,234,235],[8529,8530,8531,47,48],[7431,7432,7433,44,45],[6614,6615,6616,47,48],[7768,7769,7770,47,48],[7283,7284,7285,47,48],[6972,6973,6974,47,48],[7018,7019,7020,47,48],[8072,8073,8074,47,48]]},{"field":"gasolineOrDieselHighway","kind":"number","x":[516,526],"headerItems":[5322,5323,5324,237,238],"unit":"km/l","fuelGroup":"gasoline_or_diesel","scenario":"highway","headerText":["Gasolina","ou","Diesel","Estrada","(km/l)"],"headerItemsByPage":[[5322,5323,5324,237,238],[8529,8530,8531,50,51],[7431,7432,7433,47,48],[6614,6615,6616,50,51],[7768,7769,7770,50,51],[7283,7284,7285,50,51],[6972,6973,6974,50,51],[7018,7019,7020,50,51],[8072,8073,8074,50,51]]},{"field":"gasolineOrDieselCombined","kind":"number","x":[526,540],"headerItems":[5322,5323,5324,240,241],"unit":"km/l","fuelGroup":"gasoline_or_diesel","scenario":"combined","headerText":["Gasolina","ou","Diesel","Combinado","(km/l)"],"headerItemsByPage":[[5322,5323,5324,240,241],[8529,8530,8531,53,54],[7431,7432,7433,50,51],[6614,6615,6616,53,54],[7768,7769,7770,53,54],[7283,7284,7285,53,54],[6972,6973,6974,53,54],[7018,7019,7020,53,54],[8072,8073,8074,53,54]]},{"field":"equivalentElectricCity","kind":"number","x":[540,552],"headerItems":[5345,243,244,245,246],"unit":"km/le","mode":"electric","scenario":"city","applicabilityLabel":"VE ou VEHP Gasolina","headerText":["Modo Elétrico (km/lequivalente)","Cidade","(km/l e)","VE ou VEHP","Gasolina"],"headerItemsByPage":[[5345,243,244,245,246],[8450,56,57,58,59],[7512,53,54,55,56],[6596,56,57,58,59],[7758,56,57,58,59],[7279,56,57,58,59],[6964,56,57,58,59],[7012,56,57,58,59],[8066,56,57,58,59]]},{"field":"equivalentElectricHighway","kind":"number","x":[552,563],"headerItems":[5345,248,249,250,251,252],"unit":"km/le","mode":"electric","scenario":"highway","applicabilityLabel":"VE ou VEHP Gasolina","headerText":["Modo Elétrico (km/lequivalente)","Estrada","(km/l e)","VE ou","VEHP","Gasolina"],"headerItemsByPage":[[5345,248,249,250,251,252],[8450,61,62,63,64,65],[7512,58,59,60,61,62],[6596,61,62,63,64,65],[7758,61,62,63,64,65],[7279,61,62,63,64,65],[6964,61,62,63,64,65],[7012,61,62,63,64,65],[8066,61,62,63,64,65]]},{"field":"equivalentElectricFlexEthanolCity","kind":"number","x":[563,574],"headerItems":[5345,254,255,256,257],"unit":"km/le","mode":"electric","scenario":"city","applicabilityLabel":"VEHP FLEX Etanol","referenceFuelLabel":"Etanol","headerText":["Modo Elétrico (km/lequivalente)","Cidade","(km/l e)","VEHP FLEX","Etanol"],"headerItemsByPage":[[5345,254,255,256,257],[8450,67,68,69,70],[7512,64,65,66,67],[6596,67,68,69,70],[7758,67,68,69,70],[7279,67,68,69,70],[6964,67,68,69,70],[7012,67,68,69,70],[8066,67,68,69,70]]},{"field":"equivalentElectricFlexEthanolHighway","kind":"number","x":[574,585],"headerItems":[5345,259,260,261,262],"unit":"km/le","mode":"electric","scenario":"highway","applicabilityLabel":"VEHP FLEX Etanol","referenceFuelLabel":"Etanol","headerText":["Modo Elétrico (km/lequivalente)","Estrada","(km/l e)","VEHP FLEX","Etanol"],"headerItemsByPage":[[5345,259,260,261,262],[8450,72,73,74,75],[7512,69,70,71,72],[6596,72,73,74,75],[7758,72,73,74,75],[7279,72,73,74,75],[6964,72,73,74,75],[7012,72,73,74,75],[8066,72,73,74,75]]},{"field":"energyConsumption","kind":"number","x":[585,602],"headerItems":[5305,5306,5307],"unit":"MJ/km","headerText":["Consumo","Energético","(MJ/km)"],"headerItemsByPage":[[5305,5306,5307],[8503,8504,8505],[7427,7428,7429],[6659,6660,6661],[7762,7763,7764],[7341,7342,7343],[6968,6969,6970],[7072,7073,7074],[8097,8098,8099]]},{"field":"electricRange","kind":"number","x":[602,619],"headerItems":[5309,5310,5311,5312],"unit":"km","mode":"electric","headerText":["Autonomia","no modo","Elétrico","(km)"],"headerItemsByPage":[[5309,5310,5311,5312],[8507,8508,8509,8510],[7408,7409,7410,7411],[6663,6664,6665,6666],[7772,7773,7774,7775],[7345,7346,7347,7348],[6947,6948,6949,6950],[7076,7077,7078,7079],[8154,8155,8156,8157]]},{"field":"relativeClassLabel","kind":"text","x":[619,639],"headerItems":[5288,5289,264,265,266,267],"headerText":["Classificação","PBE","Comparação","Relativa","na","Categoria"],"headerItemsByPage":[[5288,5289,264,265,266,267],[8533,8534,77,78,79,80],[7413,7414,74,75,76],[6668,6669,77,78,79],[7746,7747,77,78,79],[7350,7351,77,78,79,80],[6952,6953,77,78,79],[7081,7082,77,78,79,80],[8159,8160,77,78,79,80]]},{"field":"generalClassLabel","kind":"text","x":[639,654],"headerItems":[5288,5289,269,270,271],"headerText":["Classificação","PBE","Comparação","Absoluta","Geral"],"headerItemsByPage":[[5288,5289,269,270,271],[8533,8534,82,83,84],[7413,7414,78,79,80],[6668,6669,81,82,83],[7746,7747,81,82,83],[7350,7351,82,83,84],[6952,6953,81,82,83],[7081,7082,82,83,84],[8159,8160,82,83,84]]},{"field":"conpetLabel","kind":"declared_label","x":[660,678],"headerItems":[5291,5292,5293,5294,5295,5296,5297,5298],"headerText":["Selo","CONPET","de","Eficiência","Energética","((A+B).A)",".","(A.(A+B))"],"headerItemsByPage":[[5291,5292,5293,5294,5295,5296,5297,5298],[8512,8513,8514,8515,8516,8517,8518,8519],[7416,7417,7418,7419,7420,7421,7422,7423],[6671,6672,6673,6674,6675,6676,6677,6678],[7749,7750,7751,7752,7753,7754,7755,7756],[7353,7354,7355,7356,7357,7358,7359,7360],[6955,6956,6957,6958,6959,6960,6961,6962],[7022,7023,7024,7025,7026,7027,7028,7029],[8076,8077,8078,8079,8080,8081,8082,8083]]}],"unassignedColumnGaps":[[654,660]],"expectedUnclassifiedBodyItems":[{"page":9,"itemIndex":7140,"str":"-","reason":"between_general_class_and_seal; do_not_force_into_either_column"}],"expectedMissingTextCounts":{"versionLabel":18,"gasolineOrDieselCity":11,"gasolineOrDieselHighway":11,"gasolineOrDieselCombined":11,"conpetLabel":3},"expectedMultilineRowCounts":{"versionLabel":6,"engineLabel":3},"pilotObservedRows":{"BYD":29,"CHEVROLET":67,"FIAT":53,"TOYOTA":40,"VW":39},"descriptorSha256":"c10d0e0b94f80a92afc34fa0ec3846390f409b63cac2006913f9a98a74e8db04"},"inmetro-pdf-2013-23-v1":{"layoutId":"inmetro-pdf-2013-23-v1","sourceSha256":"40e6bae5e3ef1b26b67e9c5d8c26afad526104602739769a78aa1bec15411620","rawSha256":"b2695edf4d31972fcd29fb5c6609bfec1a0507b7a041c78d0a9ea6f87aefc166","canonicalResultSha256":"d1bed7dee67689d65b615dfc68f5a6212675c116e985560afd62e85d1a9bff79","originalArtifactId":"7c14530c-a8e0-459e-8b0f-6a0769c6423f","pageView":[0,0,842,595],"edition":{"value":"2013","page":1,"itemIndexes":[384,408]},"internalUpdate":{"value":"12/12/2013","page":1,"itemIndexes":[388,393]},"declaredTotal":{"value":448,"page":1,"itemIndexes":[410,411,412]},"observedRows":448,"totalStatus":"observed_text_rows_match_declared_versions","rowAnchorField":"brandLabel","crossCheckAnchorFields":["modelLabel","fuelCode","transmissionLabel"],"rowTolerancePoints":{"text":7.5,"singleValue":0.1},"multilineFields":["categoryLabel","versionLabel"],"bodyYBaselineRanges":[[40,200],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[40,420],[197,420]],"expectedRowsPerPage":[6,20,25,33,29,30,31,31,33,32,30,19,20,19,20,27,24,19],"headerReferencePage":1,"headerItemIndexRangeInclusiveEveryPage":[0,110],"firstPageMetadataItemIndexRangeInclusive":[384,428],"lastPageFooterItems":[920,922],"paginationPattern":"^Página [0-9]+ / 18$","notes":[{"page":1,"itemIndexes":[425,426,427,428],"testProtocolLabel":"NBR7024","adjustmentLabel":"ajustados para simular condições mais comuns de utilização","cycle":null}],"columns":[{"field":"categoryLabel","kind":"text","x":[21,70],"headerItems":[0],"headerText":["Categoria"]},{"field":"brandLabel","kind":"text","x":[70,124],"headerItems":[2],"headerText":["Marca"]},{"field":"modelLabel","kind":"text","x":[124,179],"headerItems":[4],"headerText":["Modelo"]},{"field":"engineLabel","kind":"text","x":[179,208],"headerItems":[6],"headerText":["Motor"]},{"field":"versionLabel","kind":"text","x":[208,262],"headerItems":[8],"headerText":["Versão"]},{"field":"transmissionLabel","kind":"declared_code","x":[262,306],"headerItems":[9,10,11,34,35,36,37,38,39,40,41,42,43,44,45],"headerText":["Transmissão","Velocidades","(nº)","Manual","(M)","Automática","(A)","Automática","Dupla","Embreagem","(DCT)","Automatizada","(MTA)","Contínua","(CVT)"]},{"field":"airConditioningCode","kind":"declared_code","x":[306,329],"headerItems":[12,13,46,47,48,49],"headerText":["Ar","Cond.","Sim","(S)","Não","(N)"]},{"field":"steeringCode","kind":"declared_code","x":[329,360],"headerItems":[14,15,50,51,52,53,54,55,56,57,58],"headerText":["Direção","Assistida","Hidráulica","(H)","Mecânica","(M)","Elétrica","(E)","Eletro","hidráulica","(E H)"]},{"field":"fuelCode","kind":"declared_code","x":[360,401],"headerItems":[17,59,60,61,62,63,64],"declaredCodeMap":{"E":"ethanol","G":"gasoline","F":"flex"},"headerText":["Combustível","Etanol","(E)","Gasolina","(G)","Flex","(F)"]},{"field":"nmhc","kind":"number","x":[401,426],"headerItems":[74,75],"unit":"g/km","headerText":["NMHC","(g/km)"]},{"field":"co","kind":"number","x":[426,451],"headerItems":[76,77],"unit":"g/km","headerText":["CO","(g/km)"]},{"field":"nox","kind":"number","x":[451,477],"headerItems":[78,79],"unit":"g/km","headerText":["NOx","(g/km)"]},{"field":"relativeReductionLabel","kind":"text","x":[477,508],"headerItems":[80,81,82,83],"preserveTokens":["*","**","***","ND"],"headerText":["Redução","Relativa","ao","Limite"]},{"field":"fossilCo2Ethanol","kind":"number","x":[508,539],"headerItems":[84,101,102,104,105],"unit":"g/km","fuel":"ethanol","headerText":["Etanol","CO","2","fóssil","(g/km)"]},{"field":"fossilCo2Gasoline","kind":"number","x":[539,570],"headerItems":[86,106,107,109,110],"unit":"g/km","fuel":"gasoline","headerText":["Gasolina","CO","2","fóssil","(g/km)"]},{"field":"ethanolCity","kind":"number","x":[570,595],"headerItems":[71,87,88],"unit":"km/l","fuel":"ethanol","scenario":"city","headerText":["Etanol","Cidade","(km/l)"]},{"field":"ethanolHighway","kind":"number","x":[595,620],"headerItems":[71,89,90],"unit":"km/l","fuel":"ethanol","scenario":"highway","headerText":["Etanol","Estrada","(km/l)"]},{"field":"gasolineCity","kind":"number","x":[620,645],"headerItems":[73,91,92],"unit":"km/l","fuel":"gasoline","scenario":"city","headerText":["Gasolina","Cidade","(km/l)"]},{"field":"gasolineHighway","kind":"number","x":[645,671],"headerItems":[73,93,94],"unit":"km/l","fuel":"gasoline","scenario":"highway","headerText":["Gasolina","Estrada","(km/l)"]},{"field":"energyConsumption","kind":"number","x":[671,707],"headerItems":[24,25,26],"unit":"MJ/km","headerText":["Consumo","Energético","(MJ/km)"]},{"field":"relativeClassLabel","kind":"text","x":[707,747],"headerItems":[27,95,96,97],"headerText":["Classificação PBE 2013","Comparação","Relativa na","Categoria"]},{"field":"generalClassLabel","kind":"text","x":[747,787],"headerItems":[27,98,99,100],"headerText":["Classificação PBE 2013","Comparação","Absoluta","Geral"]},{"field":"conpetLabel","kind":"declared_label","x":[787,822],"headerItems":[28,29,30,31,32,33],"headerText":["Selo","CONPET","de","Eficiência","Energética","2013"]}],"expectedUnclassifiedBodyItems":[],"expectedMissingTextCounts":{"versionLabel":17,"conpetLabel":337},"expectedMultilineRowCounts":{"categoryLabel":135,"versionLabel":57},"pilotObservedRows":{"FIAT":41,"TOYOTA":12,"VOLKSWAGEN":43,"CHEVROLET":0,"BYD":0},"descriptorSha256":"67ecd7c4a70ad6b200435e55594ee42fbb94674af3082a618b2811aefdc3ddaf"}}'::jsonb)->(report->>'layoutId');
BEGIN
 IF (layout IS NOT NULL AND descriptor->>'name'='inmetro-pdf-candidates' AND descriptor->>'version'='1'
  AND catalogo_ops.silver_sha256(catalogo_ops.silver_canonical_json(descriptor->'contract'))='d36421e1e102b7fb37025c0ea4cf0b3ca0313a49bbb5626e3e89725a3577a481'
  AND layout_hash=layout->>'descriptorSha256' AND original.id::text=layout->>'originalArtifactId'
  AND original.sha256=layout->>'sourceSha256'
  AND report#>>'{extraction,originalArtifactId}'=original.id::text AND report#>>'{extraction,sourceSha256}'=original.sha256
  AND report#>>'{extraction,canonicalResultSha256}'=layout->>'canonicalResultSha256') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'SILVER_POLICY_LAYOUT_INCOMPATIBLE' USING ERRCODE='23514';
 END IF;
 RETURN layout;
END $$;
CREATE FUNCTION catalogo_ops.silver_numeric_mapping(layout_id text, field_key text) RETURNS jsonb
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$ SELECT ('{"inmetro-pdf-2013-23-v1":{"ethanolCity":{"domain":"fuel_consumption","unit":"km/l","fuel":"ethanol","scenario":"city","mode":null},"ethanolHighway":{"domain":"fuel_consumption","unit":"km/l","fuel":"ethanol","scenario":"highway","mode":null},"nox":{"domain":"nox_emission","unit":"g/km","fuel":null,"scenario":null,"mode":null},"fossilCo2Ethanol":{"domain":"fossil_co2_emission","unit":"g/km","fuel":"ethanol","scenario":null,"mode":null},"energyConsumption":{"domain":"energy_consumption","unit":"MJ/km","fuel":null,"scenario":null,"mode":null},"gasolineCity":{"domain":"fuel_consumption","unit":"km/l","fuel":"gasoline","scenario":"city","mode":null},"gasolineHighway":{"domain":"fuel_consumption","unit":"km/l","fuel":"gasoline","scenario":"highway","mode":null},"nmhc":{"domain":"nmhc_emission","unit":"g/km","fuel":null,"scenario":null,"mode":null},"co":{"domain":"co_emission","unit":"g/km","fuel":null,"scenario":null,"mode":null},"fossilCo2Gasoline":{"domain":"fossil_co2_emission","unit":"g/km","fuel":"gasoline","scenario":null,"mode":null}},"inmetro-pdf-2026-33-v1":{"ethanolCity":{"domain":"fuel_consumption","unit":"km/l","fuel":"ethanol","scenario":"city","mode":null},"ethanolHighway":{"domain":"fuel_consumption","unit":"km/l","fuel":"ethanol","scenario":"highway","mode":null},"nox":{"domain":"nox_emission","unit":"g/km","fuel":null,"scenario":null,"mode":null},"fossilCo2Ethanol":{"domain":"fossil_co2_emission","unit":"g/km","fuel":"ethanol","scenario":null,"mode":null},"energyConsumption":{"domain":"energy_consumption","unit":"MJ/km","fuel":null,"scenario":null,"mode":null},"ethanolCombined":{"domain":"fuel_consumption","unit":"km/l","fuel":"ethanol","scenario":"combined","mode":null},"gasolineOrDieselCity":{"domain":"fuel_consumption","unit":"km/l","fuel":null,"scenario":"city","mode":null,"fuelGroup":"gasoline_or_diesel"},"gasolineOrDieselHighway":{"domain":"fuel_consumption","unit":"km/l","fuel":null,"scenario":"highway","mode":null,"fuelGroup":"gasoline_or_diesel"},"gasolineOrDieselCombined":{"domain":"fuel_consumption","unit":"km/l","fuel":null,"scenario":"combined","mode":null,"fuelGroup":"gasoline_or_diesel"},"nmogNox":{"domain":"nmog_nox_emission","unit":"mg/km","fuel":null,"scenario":null,"mode":null},"co":{"domain":"co_emission","unit":"mg/km","fuel":null,"scenario":null,"mode":null},"fossilCo2GasolineOrDiesel":{"domain":"fossil_co2_emission","unit":"g/km","fuel":null,"scenario":null,"mode":null,"fuelGroup":"gasoline_or_diesel"},"totalCo2GasolineOrDiesel":{"domain":"total_co2_emission","unit":"g/km","fuel":null,"scenario":null,"mode":null,"fuelGroup":"gasoline_or_diesel"},"fossilCo2eVehp":{"domain":"fossil_co2e_emission","unit":"g/km","fuel":null,"scenario":null,"mode":null,"applicabilityLabel":"VEHP"},"equivalentElectricCity":{"domain":"equivalent_electric_consumption","unit":"km/le","fuel":null,"scenario":"city","mode":"electric","applicabilityLabel":"VE ou VEHP Gasolina","referenceFuelLabel":null},"equivalentElectricHighway":{"domain":"equivalent_electric_consumption","unit":"km/le","fuel":null,"scenario":"highway","mode":"electric","applicabilityLabel":"VE ou VEHP Gasolina","referenceFuelLabel":null},"equivalentElectricFlexEthanolCity":{"domain":"equivalent_electric_consumption","unit":"km/le","fuel":null,"scenario":"city","mode":"electric","applicabilityLabel":"VEHP FLEX Etanol","referenceFuelLabel":"Etanol"},"equivalentElectricFlexEthanolHighway":{"domain":"equivalent_electric_consumption","unit":"km/le","fuel":null,"scenario":"highway","mode":"electric","applicabilityLabel":"VEHP FLEX Etanol","referenceFuelLabel":"Etanol"},"electricRange":{"domain":"electric_range","unit":"km","fuel":null,"scenario":null,"mode":"electric"}}}'::jsonb)->layout_id->field_key $$;
CREATE FUNCTION catalogo_ops.silver_numeric_value(value text, domain_field text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN length(value)<=100 AND value ~ '^[+-]?[0-9]+([.][0-9]+)?$'
 THEN CASE WHEN domain_field LIKE '%_emission' THEN value::numeric>=0 ELSE value::numeric>0 END ELSE false END
$$;
CREATE FUNCTION catalogo_ops.silver_numeric_paths(refs jsonb, report jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE ref jsonb; idx jsonb; paths jsonb:='[]'; page_number integer;
BEGIN
 IF jsonb_typeof(refs) IS DISTINCT FROM 'array' OR jsonb_array_length(refs) NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 FOR ref IN SELECT value FROM jsonb_array_elements(refs) LOOP
  page_number:=(ref->>'pageNumber')::integer;
  IF page_number<1 OR jsonb_typeof(ref->'itemIndexes') IS DISTINCT FROM 'array' OR jsonb_array_length(ref->'itemIndexes') NOT BETWEEN 1 AND 1000 THEN
   RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
  FOR idx IN SELECT value FROM jsonb_array_elements(ref->'itemIndexes') LOOP
   IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(report->'pages') p,jsonb_array_elements(p->'items') i
    WHERE (p->>'pageNumber')::integer=page_number AND i->'itemIndex'=idx) THEN
    RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
   paths:=paths||jsonb_build_array(format('result.pages[%s].items[%s]',page_number-1,(idx#>>'{}')::integer));
  END LOOP;
 END LOOP;
 RETURN paths;
END $$;
CREATE FUNCTION catalogo_ops.silver_numeric_proof(ids jsonb, refs jsonb, child uuid, report jsonb) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE paths jsonb:=catalogo_ops.silver_numeric_paths(refs,report); item text;
BEGIN
 PERFORM catalogo_ops.silver_check_evidence(ids);
 FOR item IN SELECT value FROM jsonb_array_elements_text(ids) LOOP
  IF NOT EXISTS (SELECT 1 FROM bronze.evidence e WHERE e.id=item::uuid AND e.artifact_id=child
   AND e.locator_kind='json_path' AND e.locator::jsonb=paths) THEN
   RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 END LOOP;
END $$;
CREATE FUNCTION catalogo_ops.silver_numeric_field(field_request jsonb, candidate silver.candidates,
 batch silver.candidate_batches, child bronze.artifacts, original bronze.artifacts) RETURNS text
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE layout jsonb; mapping jsonb; source jsonb:=candidate.payload->'fields'->(field_request->>'sourceFieldKey');
 context jsonb:=field_request->'context'; values jsonb; expected jsonb; known jsonb; refs jsonb; attr record; note jsonb;
 column_descriptor jsonb; page_number integer; header_refs jsonb; code jsonb; item text; proof bronze.evidence;
BEGIN
 layout:=catalogo_ops.silver_numeric_layout(batch.adapter_descriptor,batch.layout_descriptor_sha256,batch.report,original);
 mapping:=catalogo_ops.silver_numeric_mapping(batch.report->>'layoutId',field_request->>'sourceFieldKey');
 IF mapping IS NULL THEN RAISE EXCEPTION 'SILVER_FIELD_UNSUPPORTED' USING ERRCODE='23514'; END IF;
 PERFORM catalogo_ops.silver_require_keys(source,ARRAY['key','text','normalizedLabel','value','normalizedDeclaredLabel','readingState',
  'diagnostics','evidence','header','expectedPosition','context','contextEvidence','calculationEligible','publicationStatus']);
 PERFORM catalogo_ops.silver_require_keys(source->'header',ARRAY['pageNumber','itemIndexes','texts']);
 PERFORM catalogo_ops.silver_require_keys(source->'evidence',ARRAY['pageNumber','itemIndexes']);
 PERFORM catalogo_ops.silver_require_keys(source->'contextEvidence',ARRAY['unit','fuel','cycle','mode','scenario','fuelGroup','applicabilityLabel','referenceFuelLabel','testProtocolLabel']);
 IF (source->>'readingState' IN ('parsed','absent_text','empty_text','marker_unresolved','invalid_value')
  AND jsonb_typeof(source->'diagnostics')='array' AND jsonb_typeof(source->'text')='string'
  AND jsonb_typeof(source#>'{header,texts}')='array' AND jsonb_array_length(source#>'{header,texts}')>0
  AND jsonb_typeof(source#>'{evidence,itemIndexes}')='array'
  AND CASE WHEN source->>'readingState'='parsed' THEN jsonb_typeof(source->'value')='string'
   AND source->>'value' ~ '^[+-]?[0-9]+([.][0-9]+)?$' AND source->>'value'=replace(btrim(source->>'text'),',','.')
   ELSE source->'value'='null'::jsonb END) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'SILVER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
 SELECT c INTO column_descriptor FROM jsonb_array_elements(layout->'columns') c WHERE c->>'field'=field_request->>'sourceFieldKey';
 page_number:=(candidate.locator->>'pageNumber')::integer;
 IF (source->>'key'=field_request->>'sourceFieldKey' AND source#>>'{header,pageNumber}'=page_number::text
  AND source#>>'{evidence,pageNumber}'=page_number::text
  AND source#>'{header,itemIndexes}'=coalesce(column_descriptor->'headerItemsByPage'->(page_number-1),column_descriptor->'headerItems')) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 header_refs:=jsonb_build_array(jsonb_build_object('pageNumber',page_number,'itemIndexes',source#>'{header,itemIndexes}'));
 PERFORM catalogo_ops.silver_numeric_paths(header_refs,batch.report);
 expected:=jsonb_build_object('unit',mapping->'unit','fuel',mapping->'fuel','scenario',mapping->'scenario','mode',mapping->'mode',
  'cycle',NULL,'fuelGroup',mapping->'fuelGroup','applicabilityLabel',mapping->'applicabilityLabel',
  'referenceFuelLabel',mapping->'referenceFuelLabel','testProtocolLabel',NULL);
 SELECT n INTO note FROM jsonb_array_elements(layout->'notes') n WHERE n ? 'testProtocolLabel' LIMIT 1;
 IF mapping->>'unit'='km/l' THEN expected:=expected||jsonb_build_object('testProtocolLabel',note->'testProtocolLabel'); END IF;
 IF mapping->>'fuelGroup'='gasoline_or_diesel' THEN
  code:=candidate.payload#>'{fields,fuelCode}';
  expected:=expected||jsonb_build_object('fuel',CASE code->>'text' WHEN 'F' THEN 'gasoline' WHEN 'G' THEN 'gasoline' WHEN 'D' THEN 'diesel' END);
  IF expected->>'fuel' IS NOT NULL AND (code#>>'{evidence,pageNumber}' IS DISTINCT FROM page_number::text
   OR jsonb_array_length(code#>'{evidence,itemIndexes}')<1) THEN RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 END IF;
 IF source->'context' IS DISTINCT FROM expected THEN RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(source#>'{evidence,itemIndexes}') idx WHERE NOT EXISTS (
  SELECT 1 FROM jsonb_array_elements(batch.report->'pages') p,jsonb_array_elements(p->'items') i
  WHERE p->>'pageNumber'=page_number::text AND i->'itemIndex'=idx AND i->>'candidateId'=candidate.payload->>'id'
   AND i->>'field'=field_request->>'sourceFieldKey' AND i->>'disposition'='candidate_field')) THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 IF expected->>'fuel' IS NOT NULL AND mapping->>'fuelGroup'='gasoline_or_diesel' AND EXISTS (
  SELECT 1 FROM jsonb_array_elements(code#>'{evidence,itemIndexes}') idx WHERE NOT EXISTS (
   SELECT 1 FROM jsonb_array_elements(batch.report->'pages') p,jsonb_array_elements(p->'items') i
   WHERE p->>'pageNumber'=page_number::text AND i->'itemIndex'=idx AND i->>'candidateId'=candidate.payload->>'id'
    AND i->>'field'='fuelCode' AND i->>'disposition'='candidate_field')) THEN
  RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 values:=(context-'qualifiers')||(context->'qualifiers');
 IF jsonb_typeof(field_request->'contextEvidence') IS DISTINCT FROM 'object' OR EXISTS (
  SELECT 1 FROM jsonb_object_keys(field_request->'contextEvidence') k WHERE values->k IS NULL OR values->k='null'::jsonb) THEN
  RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 IF mapping->>'domain' IN ('equivalent_electric_consumption','electric_range') AND
  (values->'fuel' IS DISTINCT FROM 'null'::jsonb OR values->>'mode' IS DISTINCT FROM 'electric') THEN
  RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 IF mapping->>'domain'='equivalent_electric_consumption' AND values->'referenceFuelLabel' IS DISTINCT FROM coalesce(mapping->'referenceFuelLabel','null'::jsonb)
  OR mapping->>'fuelGroup'='gasoline_or_diesel' AND values->>'fuel' IS NOT NULL AND values->>'fuel' NOT IN ('gasoline','diesel') THEN
  RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
 known:=expected||jsonb_build_object('documentEdition',layout#>'{edition,value}');
 FOR attr IN SELECT key,value FROM jsonb_each(known) WHERE value<>'null'::jsonb LOOP
  IF values->attr.key IS DISTINCT FROM attr.value THEN RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
  refs:=CASE WHEN attr.key='documentEdition' THEN jsonb_build_array(jsonb_build_object('pageNumber',layout#>'{edition,page}','itemIndexes',layout#>'{edition,itemIndexes}'))
   WHEN attr.key='testProtocolLabel' THEN jsonb_build_array(jsonb_build_object('pageNumber',note->'page','itemIndexes',note->'itemIndexes'))
   WHEN attr.key='fuel' AND mapping->>'fuelGroup'='gasoline_or_diesel' THEN header_refs||jsonb_build_array(code->'evidence') ELSE header_refs END;
  IF attr.key<>'documentEdition' AND source->'contextEvidence'->attr.key IS DISTINCT FROM refs THEN
   RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
  PERFORM catalogo_ops.silver_numeric_proof(field_request->'contextEvidence'->attr.key,refs,child.id,batch.report);
 END LOOP;
 IF EXISTS (SELECT 1 FROM jsonb_each(source->'contextEvidence') x WHERE expected->x.key IS NULL
  OR expected->x.key='null'::jsonb AND x.value<>'null'::jsonb) THEN RAISE EXCEPTION 'SILVER_LOCATOR_INVALID' USING ERRCODE='23514'; END IF;
 IF field_request->>'state'='confirmed' THEN
  IF NOT catalogo_ops.silver_numeric_value(field_request->>'value',mapping->>'domain') OR source->>'readingState' IS DISTINCT FROM 'parsed'
   OR NOT catalogo_ops.silver_numeric_value(source->>'value',mapping->>'domain') OR jsonb_array_length(source#>'{evidence,itemIndexes}') IS DISTINCT FROM 1
   OR source->>'value' IS DISTINCT FROM replace(btrim(source->>'text'),',','.') THEN RAISE EXCEPTION 'SILVER_VALUE_INVALID' USING ERRCODE='23514'; END IF;
  PERFORM catalogo_ops.silver_numeric_paths(jsonb_build_array(source->'evidence'),batch.report);
 END IF;
 IF field_request->>'decision' IN ('correct','resolve_conflict') AND field_request->>'value' IS NOT NULL THEN
  FOR item IN SELECT value FROM jsonb_array_elements_text(field_request->'valueEvidenceIds') LOOP
   SELECT * INTO proof FROM bronze.evidence WHERE id=item::uuid;
   IF proof.artifact_id=child.id THEN
    PERFORM catalogo_ops.silver_numeric_proof(jsonb_build_array(item),jsonb_build_array(source->'evidence'),child.id,batch.report);
    IF source->>'value' IS DISTINCT FROM field_request->>'value' THEN RAISE EXCEPTION 'SILVER_EVIDENCE_VALUE_MISMATCH' USING ERRCODE='23514'; END IF;
   ELSIF proof.locator_kind<>'excerpt' OR NOT EXISTS (SELECT 1 FROM regexp_matches(proof.excerpt,'([+-]?[0-9]+(?:[.,][0-9]+)*)','g') token
    WHERE replace(token[1],',','.')=field_request->>'value') THEN
    RAISE EXCEPTION 'SILVER_EVIDENCE_VALUE_MISMATCH' USING ERRCODE='23514'; END IF;
  END LOOP;
 END IF;
 RETURN mapping->>'domain';
END $$;

CREATE OR REPLACE FUNCTION catalogo_ops.persist_candidate_batch(p_task_id uuid,p_attempt_id uuid,p_token uuid,
  p_identity text,p_output text,p_candidate_texts jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET lock_timeout = '10s' AS $$
#variable_conflict use_variable
DECLARE ident jsonb; output jsonb; key text; output_hash text; run_id uuid; task_payload jsonb;
  child bronze.artifacts; original bronze.artifacts; saved silver.candidate_batches; item record; row_payload jsonb; batch_id uuid;
BEGIN
  IF NOT pg_has_role(session_user,'catalogo_ingest','MEMBER') THEN RAISE EXCEPTION 'CANDIDATE_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
  IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
    RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
  IF octet_length(p_identity)>1048576 OR octet_length(p_output)>134217728 OR p_identity IS NULL OR p_output IS NULL THEN
    RAISE EXCEPTION 'CANDIDATE_LIMIT' USING ERRCODE='23514'; END IF;
  ident:=p_identity::jsonb; output:=p_output::jsonb;
  PERFORM catalogo_ops.silver_require_keys(ident,ARRAY['stagingContractVersion','extractionArtifactId','extractionArtifactSha256','canonicalResultSha256','adapterDescriptor','layoutDescriptorSha256']);
  IF (ident->>'stagingContractVersion'='1' AND ident#>>'{adapterDescriptor,name}'='inmetro-pdf-candidates'
    AND ident#>>'{adapterDescriptor,version}'='1' AND jsonb_typeof(ident->'adapterDescriptor')='object'
    AND output->>'layoutId' IN ('inmetro-pdf-2013-23-v1','inmetro-pdf-2026-33-v1') AND output->>'classification'='supported_layout'
    AND output->>'contractId'='inmetro-pdf-text-candidates-v1' AND output->>'schemaVersion'='1'
    AND output->'adapter'=jsonb_build_object('name','inmetro-pdf-candidates','version','1')
    AND output->>'publicationStatus'='pending_review'
    AND jsonb_typeof(output->'candidates')='array' AND jsonb_typeof(p_candidate_texts)='array') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CANDIDATE_LAYOUT_UNSUPPORTED' USING ERRCODE='23514'; END IF;
  IF jsonb_array_length(output->'candidates')>100000 OR jsonb_array_length(p_candidate_texts)<>jsonb_array_length(output->'candidates') THEN
    RAISE EXCEPTION 'CANDIDATE_COUNT' USING ERRCODE='23514'; END IF;
  IF octet_length(p_candidate_texts::text)>268435456 THEN RAISE EXCEPTION 'CANDIDATE_LIMIT' USING ERRCODE='23514'; END IF;
  key:=catalogo_ops.silver_sha256(p_identity); output_hash:=catalogo_ops.silver_sha256(p_output);
  task_payload:=jsonb_build_object('batchKey',key,'identity',ident);
  run_id:=catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
  SELECT * INTO child FROM bronze.artifacts WHERE id=(ident->>'extractionArtifactId')::uuid;
  SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
  IF (child.kind='extraction' AND original.kind='original' AND child.source_id=original.source_id
    AND child.sha256=ident->>'extractionArtifactSha256' AND child.usage_terms=original.usage_terms
    AND child.provenance_status='documented' AND original.provenance_status='documented'
    AND child.media_type='application/json' AND original.media_type='application/pdf'
    AND child.byte_length BETWEEN 1 AND 16777216 AND original.byte_length>0
    AND child.edition IS NOT DISTINCT FROM original.edition
    AND child.source_url IS NOT DISTINCT FROM original.source_url
    AND child.document_date IS NOT DISTINCT FROM original.document_date
    AND child.published_at IS NOT DISTINCT FROM original.published_at
    AND output#>>'{extraction,canonicalResultSha256}'=ident->>'canonicalResultSha256'
    AND output#>>'{extraction,originalArtifactId}'=original.id::text
    AND output#>>'{extraction,sourceSha256}'=original.sha256) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'CANDIDATE_PROVENANCE' USING ERRCODE='23514'; END IF;
  IF output->>'layoutId'='inmetro-pdf-2026-33-v1' THEN
    PERFORM catalogo_ops.silver_numeric_layout(ident->'adapterDescriptor',ident->>'layoutDescriptorSha256',output,original);
  END IF;
  PERFORM catalogo_ops.lock_acquisition_source(original.source_id,original.usage_terms);
  PERFORM pg_advisory_xact_lock(hashtextextended(key,743923));
  PERFORM catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
  SELECT * INTO saved FROM silver.candidate_batches WHERE batch_key=key;
  IF FOUND THEN
    IF saved.identity<>ident OR saved.output_sha256<>output_hash OR saved.report<>(output-'candidates')
      OR saved.candidate_count<>jsonb_array_length(output->'candidates') THEN
      RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514'; END IF;
    batch_id:=saved.id;
  ELSE
    INSERT INTO silver.candidate_batches(batch_key,extraction_artifact_id,canonical_result_sha256,staging_contract_version,
      adapter_descriptor,layout_descriptor_sha256,output_sha256,identity,report,candidate_count,run_id)
    VALUES(key,child.id,ident->>'canonicalResultSha256',1,ident->'adapterDescriptor',ident->>'layoutDescriptorSha256',
      output_hash,ident,output-'candidates',jsonb_array_length(output->'candidates'),run_id) RETURNING id INTO batch_id;
  END IF;
  FOR item IN SELECT value,ordinality FROM jsonb_array_elements(p_candidate_texts) WITH ORDINALITY LOOP
    IF jsonb_typeof(item.value)<>'string' THEN RAISE EXCEPTION 'CANDIDATE_INVALID_ROW' USING ERRCODE='23514'; END IF;
    row_payload:=(item.value#>>'{}')::jsonb;
    IF row_payload IS DISTINCT FROM output->'candidates'->(item.ordinality::integer-1)
      OR (row_payload->>'identityStatus'='pending_review' AND row_payload->'subjectId'='null'::jsonb
        AND row_payload->'canonicalIdentity'='null'::jsonb AND row_payload->'modelYear'='null'::jsonb
        AND row_payload->'canonicalPropulsion'='null'::jsonb) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'CANDIDATE_INVALID_ROW' USING ERRCODE='23514'; END IF;
    IF saved.id IS NULL THEN
      INSERT INTO silver.candidates(batch_id,ordinal,source_candidate_key,locator,candidate_sha256,payload)
      VALUES(batch_id,item.ordinality-1,row_payload->>'id',row_payload->'locator',catalogo_ops.silver_sha256(item.value#>>'{}'),row_payload);
    ELSIF NOT EXISTS (SELECT 1 FROM silver.candidates c WHERE c.batch_id=saved.id AND c.ordinal=item.ordinality-1
      AND c.payload=row_payload AND c.candidate_sha256=catalogo_ops.silver_sha256(item.value#>>'{}')) THEN
      RAISE EXCEPTION 'CANDIDATE_CONFLICT' USING ERRCODE='23514';
    END IF;
  END LOOP;
  PERFORM catalogo_ops.silver_guard_lease(p_task_id,p_attempt_id,p_token,task_payload);
  RETURN jsonb_build_object('batchId',batch_id,'reused',saved.id IS NOT NULL,'candidateCount',jsonb_array_length(output->'candidates'));
END $$;

CREATE OR REPLACE FUNCTION catalogo_ops.apply_silver_review(p_request text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET lock_timeout = '10s' AS $$
#variable_conflict use_variable
DECLARE req jsonb; req_hash text; candidate silver.candidates; batch silver.candidate_batches;
  child bronze.artifacts; original bronze.artifacts; existing catalogo_ops.silver_reviews; head catalogo_ops.silver_reviews;
  identity jsonb; attrs jsonb; attr record; field_request jsonb; source_field jsonb; context jsonb; qualifiers jsonb;
  context_proof jsonb; vehicle silver.vehicles; family silver.families; prior silver.observations;
  subject_id uuid; family_id uuid; review_id uuid; ctx_id uuid; ev_id uuid; observation_id uuid; technical_id uuid;
  source_row record; lock_id uuid; ids jsonb; all_evidence uuid[]:='{}'; compared uuid[]; expected uuid[]; resolved uuid[]; context_ids uuid[];
  domain_field text; field_key text; decision text; target_state text; actual_state text; val text; fuel text; scenario text;
  complete_context boolean; prior_subject uuid; sequence_number integer; result_ids jsonb:='[]'; observed_count integer:=0;
BEGIN
  IF NOT pg_has_role(session_user,'catalogo_reviewer','MEMBER') THEN RAISE EXCEPTION 'SILVER_REVIEW_UNAUTHORIZED' USING ERRCODE='42501'; END IF;
  IF current_setting('statement_timeout')::interval NOT BETWEEN interval '1 millisecond' AND interval '60 seconds' THEN
    RAISE EXCEPTION 'SILVER_STATEMENT_TIMEOUT_REQUIRED' USING ERRCODE='23514'; END IF;
  IF p_request IS NULL OR octet_length(p_request)>1048576 THEN RAISE EXCEPTION 'SILVER_REQUEST_LIMIT' USING ERRCODE='23514'; END IF;
  req:=p_request::jsonb; req_hash:=catalogo_ops.silver_sha256(p_request);
  PERFORM catalogo_ops.silver_require_keys(req,ARRAY['reviewKey','candidateId','candidateSha256','policyVersion','expectedPreviousReviewId','action','reason','identity','fields']);
  IF (req->>'policyVersion' IN ('inmetro-liquid-2013-v1','inmetro-numeric-pdf-v1') AND req->>'action' IN ('defer','reject','approve_fields','correct_fields','resolve_conflict')
    AND length(btrim(req->>'reason')) BETWEEN 1 AND 4000 AND length(btrim(req->>'reviewKey')) BETWEEN 1 AND 200
    AND jsonb_typeof(req->'fields')='array' AND jsonb_array_length(req->'fields')<=CASE WHEN req->>'policyVersion'='inmetro-numeric-pdf-v1' THEN 33 ELSE 32 END) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'SILVER_INVALID_REQUEST' USING ERRCODE='23514'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(req->>'reviewKey',743925));
  SELECT * INTO existing FROM catalogo_ops.silver_reviews WHERE review_key=req->>'reviewKey';
  IF FOUND THEN
    IF existing.request<>req OR existing.proposal_sha256<>req_hash THEN RAISE EXCEPTION 'SILVER_REVIEW_CONFLICT' USING ERRCODE='23514'; END IF;
    SELECT coalesce(jsonb_agg(f.observation_id ORDER BY f.source_field_key) FILTER (WHERE f.observation_id IS NOT NULL),'[]')
      INTO result_ids FROM catalogo_ops.silver_review_fields f WHERE f.review_id=existing.id;
    RETURN jsonb_build_object('reviewId',existing.id,'reused',true,'observationIds',result_ids);
  END IF;
  SELECT * INTO candidate FROM silver.candidates WHERE id=(req->>'candidateId')::uuid FOR UPDATE;
  IF NOT FOUND OR candidate.candidate_sha256 IS DISTINCT FROM req->>'candidateSha256' THEN
    RAISE EXCEPTION 'SILVER_CANDIDATE_CHANGED' USING ERRCODE='23514'; END IF;
  SELECT * INTO batch FROM silver.candidate_batches WHERE id=candidate.batch_id;
  SELECT * INTO child FROM bronze.artifacts WHERE id=batch.extraction_artifact_id;
  SELECT * INTO original FROM bronze.artifacts WHERE id=child.parent_id;
  IF req->>'policyVersion'='inmetro-liquid-2013-v1' AND batch.report->>'layoutId' IS DISTINCT FROM 'inmetro-pdf-2013-23-v1' THEN
    RAISE EXCEPTION 'SILVER_POLICY_LAYOUT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
  IF req->>'policyVersion'='inmetro-numeric-pdf-v1' THEN
    PERFORM catalogo_ops.silver_numeric_layout(batch.adapter_descriptor,batch.layout_descriptor_sha256,batch.report,original);
  END IF;
  SELECT * INTO head FROM catalogo_ops.silver_reviews WHERE candidate_id=candidate.id ORDER BY sequence DESC LIMIT 1;
  IF head.id IS DISTINCT FROM (req->>'expectedPreviousReviewId')::uuid THEN RAISE EXCEPTION 'SILVER_PROPOSAL_STALE' USING ERRCODE='23514'; END IF;
  sequence_number:=coalesce(head.sequence,0)+1;
  identity:=nullif(req->'identity','null');
  -- Collect only typed evidence slots; arbitrary JSON strings never become IDs.
  IF identity IS NOT NULL THEN
    PERFORM catalogo_ops.silver_require_keys(identity,ARRAY['vehicleId','familyId','expectedVehicle','expectedFamily','attributes','evidence','reason']);
    IF jsonb_typeof(identity->'evidence') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'SILVER_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    FOR ids IN SELECT value FROM jsonb_each(identity->'evidence') LOOP
      PERFORM catalogo_ops.silver_check_evidence(ids);
      SELECT all_evidence || array_agg(value::uuid) INTO all_evidence FROM jsonb_array_elements_text(ids);
    END LOOP;
  END IF;
  FOR field_request IN SELECT value FROM jsonb_array_elements(req->'fields') LOOP
    PERFORM catalogo_ops.silver_require_keys(field_request,ARRAY['sourceFieldKey','decision','reason'],
      ARRAY['state','value','context','contextEvidence','valueEvidenceIds','comparedObservationIds','supersedesId']);
    IF jsonb_typeof(field_request->'contextEvidence')='object' THEN
      FOR ids IN SELECT value FROM jsonb_each(field_request->'contextEvidence') LOOP
        PERFORM catalogo_ops.silver_check_evidence(ids);
        SELECT all_evidence || array_agg(value::uuid) INTO all_evidence FROM jsonb_array_elements_text(ids);
      END LOOP;
    END IF;
    IF field_request ? 'valueEvidenceIds' THEN
      PERFORM catalogo_ops.silver_check_evidence(field_request->'valueEvidenceIds');
      SELECT all_evidence || array_agg(value::uuid) INTO all_evidence FROM jsonb_array_elements_text(field_request->'valueEvidenceIds');
    END IF;
  END LOOP;
  FOR source_row IN
    WITH RECURSIVE lineage AS (
      SELECT a.id,a.parent_id,a.source_id,a.usage_terms FROM bronze.artifacts a
        WHERE a.id=child.id OR a.id IN (SELECT e.artifact_id FROM bronze.evidence e WHERE e.id=ANY(all_evidence))
      UNION
      SELECT a.id,a.parent_id,a.source_id,a.usage_terms FROM bronze.artifacts a JOIN lineage l ON a.id=l.parent_id
    ) SELECT DISTINCT source_id,usage_terms FROM lineage ORDER BY source_id,usage_terms
  LOOP PERFORM catalogo_ops.lock_acquisition_source(source_row.source_id,source_row.usage_terms); END LOOP;
  IF req->>'action' IN ('defer','reject') THEN
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(req->'fields') f WHERE f->>'decision' NOT IN ('defer','reject')) THEN
      RAISE EXCEPTION 'SILVER_ACTION_MISMATCH' USING ERRCODE='23514'; END IF;
  ELSE
    IF identity IS NULL THEN RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    attrs:=identity->'attributes';
    PERFORM catalogo_ops.silver_require_keys(attrs,ARRAY['brandName','familyName','versionName','modelYear','manufactureYear','powertrain','engineName','transmission','market']);
    IF EXISTS (SELECT 1 FROM unnest(ARRAY['brandName','familyName','versionName','engineName','transmission','market','modelYear']) k
      WHERE nullif(btrim(attrs->>k),'') IS NULL) OR (jsonb_typeof(identity->'reason')='string'
        AND length(btrim(identity->>'reason')) BETWEEN 1 AND 4000) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_each(attrs) a WHERE a.value<>'null'::jsonb AND
      CASE WHEN a.key IN ('modelYear','manufactureYear') THEN jsonb_typeof(a.value)<>'number' OR a.value::text !~ '^[0-9]{4}$'
      ELSE jsonb_typeof(a.value)<>'string' OR length(btrim(a.value#>>'{}')) NOT BETWEEN 1 AND 1000 END) THEN
      RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    FOR attr IN SELECT key,value FROM jsonb_each(attrs) WHERE value<>'null'::jsonb LOOP
      technical_id:=catalogo_ops.silver_check_evidence(identity->'evidence'->attr.key,
        CASE WHEN attr.key='modelYear' THEN original.id ELSE NULL END);
      IF attr.key='modelYear' AND EXISTS (SELECT 1 FROM bronze.evidence e
        WHERE e.id IN (SELECT value::uuid FROM jsonb_array_elements_text(identity->'evidence'->attr.key)) AND e.artifact_id=child.id) THEN
        RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    END LOOP;
    subject_id:=(identity->>'vehicleId')::uuid; family_id:=(identity->>'familyId')::uuid;
    IF subject_id IS NULL OR family_id IS NULL OR subject_id=family_id THEN RAISE EXCEPTION 'IDENTITY_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
    FOR lock_id IN SELECT id FROM unnest(ARRAY[subject_id,family_id]) id ORDER BY id LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(lock_id::text,743924));
    END LOOP;
    PERFORM 1 FROM silver.subjects s WHERE s.id IN (subject_id,family_id) ORDER BY s.id FOR UPDATE;
    SELECT * INTO vehicle FROM silver.vehicles WHERE id=subject_id FOR UPDATE;
    SELECT * INTO family FROM silver.families WHERE id=family_id FOR UPDATE;
    IF (CASE WHEN vehicle.id IS NULL THEN 'null'::jsonb ELSE to_jsonb(vehicle) END) IS DISTINCT FROM identity->'expectedVehicle'
      OR (CASE WHEN family.id IS NULL THEN 'null'::jsonb ELSE to_jsonb(family) END) IS DISTINCT FROM identity->'expectedFamily' THEN
      RAISE EXCEPTION 'SILVER_IDENTITY_STALE' USING ERRCODE='23514'; END IF;
    SELECT r.subject_id INTO prior_subject FROM catalogo_ops.silver_reviews r
      WHERE r.candidate_id=candidate.id AND r.subject_id IS NOT NULL ORDER BY sequence DESC LIMIT 1;
    IF prior_subject IS NOT NULL AND prior_subject<>subject_id THEN RAISE EXCEPTION 'SILVER_IDENTITY_REMAP_UNSUPPORTED' USING ERRCODE='23514'; END IF;
    IF family.resolution_state='resolved' AND (family.brand_name IS DISTINCT FROM attrs->>'brandName' OR family.name IS DISTINCT FROM attrs->>'familyName') THEN
      RAISE EXCEPTION 'SILVER_IDENTITY_IMMUTABLE' USING ERRCODE='23514'; END IF;
    IF vehicle.resolution_state='resolved' AND
      jsonb_build_object('familyId',vehicle.family_id,'versionName',vehicle.version_name,'modelYear',vehicle.model_year,
        'manufactureYear',vehicle.manufacture_year,'powertrain',vehicle.powertrain,'engineName',vehicle.engine_name,
        'transmission',vehicle.transmission,'market',vehicle.market)
      IS DISTINCT FROM (attrs-'brandName'-'familyName') || jsonb_build_object('familyId',family_id) THEN
      RAISE EXCEPTION 'SILVER_IDENTITY_IMMUTABLE' USING ERRCODE='23514'; END IF;
    IF family.id IS NULL THEN
      INSERT INTO silver.subjects(id,kind) VALUES(family_id,'family');
      INSERT INTO silver.families(id) VALUES(family_id);
    ELSIF family.resolution_state NOT IN ('pending','resolved') THEN RAISE EXCEPTION 'SILVER_IDENTITY_AMBIGUOUS' USING ERRCODE='23514'; END IF;
    UPDATE silver.families SET brand_name=attrs->>'brandName',name=attrs->>'familyName',resolution_state='resolved',
      identity_evidence_id=(identity#>>'{evidence,brandName,0}')::uuid WHERE id=family_id AND resolution_state='pending';
    IF vehicle.id IS NULL THEN
      INSERT INTO silver.subjects(id,kind) VALUES(subject_id,'vehicle');
      INSERT INTO silver.vehicles(id) VALUES(subject_id);
    ELSIF vehicle.resolution_state NOT IN ('pending','resolved') THEN RAISE EXCEPTION 'SILVER_IDENTITY_AMBIGUOUS' USING ERRCODE='23514'; END IF;
    UPDATE silver.vehicles SET family_id=family_id,version_name=attrs->>'versionName',
      model_year=(attrs->>'modelYear')::smallint,manufacture_year=(attrs->>'manufactureYear')::smallint,
      powertrain=attrs->>'powertrain',engine_name=attrs->>'engineName',transmission=attrs->>'transmission',market=attrs->>'market',
      resolution_state='resolved',identity_evidence_id=(identity#>>'{evidence,modelYear,0}')::uuid
      WHERE id=subject_id AND resolution_state='pending';
  END IF;
  INSERT INTO catalogo_ops.silver_reviews(review_key,candidate_id,sequence,previous_review_id,action,proposal_sha256,
    policy_version,identity_snapshot,subject_id,reason,request)
  VALUES(req->>'reviewKey',candidate.id,sequence_number,head.id,req->>'action',req_hash,req->>'policyVersion',identity,
    subject_id,req->>'reason',req) RETURNING id INTO review_id;
  FOR field_request IN SELECT value FROM jsonb_array_elements(req->'fields') ORDER BY value->>'sourceFieldKey' LOOP
    field_key:=field_request->>'sourceFieldKey'; decision:=field_request->>'decision'; source_field:=candidate.payload->'fields'->field_key;
    IF source_field IS NULL OR decision NOT IN ('defer','reject','approve','correct','resolve_conflict')
      OR nullif(btrim(field_request->>'reason'),'') IS NULL THEN RAISE EXCEPTION 'SILVER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
    IF decision IN ('defer','reject') THEN
      IF field_request - ARRAY['sourceFieldKey','decision','reason'] <> '{}'::jsonb THEN RAISE EXCEPTION 'SILVER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
      INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason)
        VALUES(review_id,field_key,decision,field_request->>'reason');
      CONTINUE;
    END IF;
    IF (decision='approve' AND req->>'action'<>'approve_fields') OR (decision='correct' AND req->>'action'<>'correct_fields')
      OR (decision='resolve_conflict' AND req->>'action'<>'resolve_conflict') OR subject_id IS NULL THEN
      RAISE EXCEPTION 'SILVER_ACTION_MISMATCH' USING ERRCODE='23514'; END IF;
    domain_field:='fuel_consumption';
    IF req->>'policyVersion'='inmetro-numeric-pdf-v1' THEN
      domain_field:=catalogo_ops.silver_numeric_field(field_request,candidate,batch,child,original);
    ELSE
    IF field_key NOT IN ('ethanolCity','ethanolHighway','gasolineCity','gasolineHighway') THEN RAISE EXCEPTION 'SILVER_FIELD_UNSUPPORTED' USING ERRCODE='23514'; END IF;
    END IF;
    fuel:=CASE WHEN field_key LIKE 'ethanol%' THEN 'ethanol' ELSE 'gasoline' END;
    scenario:=CASE WHEN field_key LIKE '%City' THEN 'city' ELSE 'highway' END;
    target_state:=field_request->>'state'; val:=field_request->>'value'; context:=field_request->'context';
    context_proof:=field_request->'contextEvidence';
    PERFORM catalogo_ops.silver_require_keys(context,ARRAY['unit','fuel','scenario','cycle','mode','qualifiers']);
    PERFORM catalogo_ops.silver_require_keys(context->'qualifiers',ARRAY['testProtocolLabel','referenceFuelLabel','fuelGroup','applicabilityLabel','documentEdition']);
    IF EXISTS (SELECT 1 FROM jsonb_each((context-'qualifiers') || (context->'qualifiers')) a
      WHERE a.value<>'null'::jsonb AND (jsonb_typeof(a.value)<>'string' OR length(btrim(a.value#>>'{}')) NOT BETWEEN 1 AND 1000)) THEN
      RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
    IF req->>'policyVersion'='inmetro-liquid-2013-v1' AND (context->>'unit'='km/l' AND context->>'fuel'=fuel AND context->>'scenario'=scenario
      AND source_field#>>'{context,unit}'='km/l' AND source_field#>>'{context,fuel}'=fuel
      AND source_field#>>'{context,scenario}'=scenario AND jsonb_typeof(context_proof)='object') IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
    FOR attr IN SELECT key,value FROM jsonb_each((context-'qualifiers') || (context->'qualifiers')) WHERE value<>'null'::jsonb LOOP
      PERFORM catalogo_ops.silver_check_evidence(context_proof->attr.key);
      -- Unknown dimensions require a complement, never the same PDF header
      -- interpreted as a cycle/model year because its edition/protocol is known.
      IF attr.key<>'documentEdition' AND (source_field->'context'->attr.key IS NULL OR source_field->'context'->attr.key='null'::jsonb
        OR source_field->'context'->attr.key<>attr.value) THEN
        PERFORM catalogo_ops.silver_check_evidence(context_proof->attr.key,original.id);
        IF EXISTS (SELECT 1 FROM bronze.evidence e WHERE e.id IN (SELECT value::uuid FROM jsonb_array_elements_text(context_proof->attr.key)) AND e.artifact_id=child.id) THEN
          RAISE EXCEPTION 'SILVER_CONTEXT_EVIDENCE_REQUIRED' USING ERRCODE='23514'; END IF;
      END IF;
    END LOOP;
    IF req->>'policyVersion'='inmetro-liquid-2013-v1' AND context#>>'{qualifiers,documentEdition}' IS DISTINCT FROM original.edition THEN RAISE EXCEPTION 'SILVER_CONTEXT_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
    IF target_state='confirmed' THEN
      IF val IS NULL OR jsonb_typeof(field_request->'value')<>'string' OR length(val)>100 OR NOT catalogo_ops.silver_numeric_value(val,domain_field) OR req->>'policyVersion'='inmetro-liquid-2013-v1' AND val !~ '^[+]?[0-9]+([.][0-9]+)?$' THEN
        RAISE EXCEPTION 'SILVER_VALUE_INVALID' USING ERRCODE='23514'; END IF;
      IF decision='approve' AND (source_field->>'readingState' IS DISTINCT FROM 'parsed' OR source_field->>'value' IS DISTINCT FROM val
        OR source_field->'diagnostics' IS DISTINCT FROM '[]'::jsonb) THEN RAISE EXCEPTION 'SILVER_VALUE_REQUIRES_CORRECTION' USING ERRCODE='23514'; END IF;
    ELSIF target_state='missing' THEN
      IF field_request->'value' IS DISTINCT FROM 'null'::jsonb OR source_field->>'readingState' NOT IN ('absent_text','empty_text') THEN
        RAISE EXCEPTION 'SILVER_MISSING_INVALID' USING ERRCODE='23514'; END IF;
    ELSIF target_state='invalid' THEN
      IF field_request->'value' IS DISTINCT FROM 'null'::jsonb OR source_field->>'readingState' NOT IN ('invalid_value','parsed') THEN
        RAISE EXCEPTION 'SILVER_INVALID_STATE' USING ERRCODE='23514'; END IF;
    ELSE RAISE EXCEPTION 'SILVER_STATE_UNSUPPORTED' USING ERRCODE='23514'; END IF;
    IF source_field->>'readingState'='marker_unresolved' THEN RAISE EXCEPTION 'SILVER_MARKER_UNRESOLVED' USING ERRCODE='23514'; END IF;
    IF decision IN ('correct','resolve_conflict') THEN
      ev_id:=catalogo_ops.silver_check_evidence(field_request->'valueEvidenceIds');
    ELSE
      IF field_request ? 'valueEvidenceIds' THEN RAISE EXCEPTION 'SILVER_FIELD_INVALID' USING ERRCODE='23514'; END IF;
      ev_id:=catalogo_ops.silver_item_evidence(child.id,batch.report,jsonb_build_array(
        CASE WHEN target_state='missing' THEN source_field->'header' ELSE source_field->'evidence' END));
    END IF;
    qualifiers:=context->'qualifiers';
    complete_context:=context->>'cycle' IS NOT NULL AND context->>'mode' IS NOT NULL
      AND qualifiers->>'testProtocolLabel' IS NOT NULL AND qualifiers->>'referenceFuelLabel' IS NOT NULL;
    IF req->>'policyVersion'='inmetro-numeric-pdf-v1' THEN
      complete_context:=complete_context AND context->>'unit' IS NOT NULL AND context->>'fuel' IS NOT NULL AND context->>'scenario' IS NOT NULL;
    END IF;
    IF NOT complete_context THEN qualifiers:=qualifiers || jsonb_build_object('_candidateId',candidate.id,'_sourceFieldKey',field_key); END IF;
    ctx_id:=NULL; context_ids:='{}';
    IF complete_context OR decision='correct' THEN
      SELECT coalesce(array_agg(c.id ORDER BY c.id),'{}') INTO context_ids FROM silver.contexts c WHERE c.unit=context->>'unit' AND c.fuel IS NOT DISTINCT FROM context->>'fuel' AND c.scenario IS NOT DISTINCT FROM context->>'scenario'
        AND c.cycle IS NOT DISTINCT FROM context->>'cycle' AND c.mode IS NOT DISTINCT FROM context->>'mode'
        AND c.qualifiers=qualifiers AND c.price_kind IS NULL AND c.currency IS NULL AND c.purchase_condition IS NULL
        AND c.model_year IS NULL AND c.reference_month IS NULL AND c.valid_from IS NULL AND c.valid_until IS NULL
        AND c.verified_at IS NULL AND c.expires_at IS NULL;
      ctx_id:=context_ids[1];
    END IF;
    IF decision='correct' THEN
      SELECT * INTO prior FROM silver.observations WHERE id=(field_request->>'supersedesId')::uuid;
      IF prior.id IS NULL OR prior.subject_id<>subject_id OR prior.field<>domain_field OR NOT prior.context_id=ANY(context_ids)
        OR NOT EXISTS (SELECT 1 FROM catalogo_ops.silver_review_fields f WHERE f.observation_id=prior.id)
        OR EXISTS (SELECT 1 FROM silver.observations o WHERE o.supersedes_id=prior.id) THEN
        RAISE EXCEPTION 'SILVER_CORRECTION_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
      ctx_id:=prior.context_id;
    ELSE
      prior:=NULL;
      IF field_request ? 'supersedesId' THEN RAISE EXCEPTION 'SILVER_CORRECTION_INCOMPATIBLE' USING ERRCODE='23514'; END IF;
    END IF;
    IF ctx_id IS NULL THEN
      INSERT INTO silver.contexts(unit,fuel,scenario,cycle,mode,qualifiers)
        VALUES(context->>'unit',context->>'fuel',context->>'scenario',context->>'cycle',context->>'mode',qualifiers) RETURNING id INTO ctx_id;
      context_ids:=ARRAY[ctx_id];
    END IF;
    -- Current heads exclude superseded and explicitly resolved observations.
    SELECT coalesce(array_agg(o.id ORDER BY o.id),'{}') INTO compared FROM silver.observations o
      WHERE o.subject_id=subject_id AND o.field=domain_field AND o.context_id=ANY(context_ids) AND o.state IN ('confirmed','conflicting')
        AND NOT EXISTS (SELECT 1 FROM silver.observations newer WHERE newer.supersedes_id=o.id)
        AND NOT EXISTS (SELECT 1 FROM catalogo_ops.silver_review_fields f WHERE o.id=ANY(f.resolved_observation_ids));
    IF jsonb_typeof(field_request->'comparedObservationIds') IS DISTINCT FROM 'array'
      OR jsonb_array_length(field_request->'comparedObservationIds')>1000 THEN RAISE EXCEPTION 'SILVER_COMPARISON_REQUIRED' USING ERRCODE='23514'; END IF;
    SELECT coalesce(array_agg(value::uuid ORDER BY value::uuid),'{}') INTO expected FROM jsonb_array_elements_text(field_request->'comparedObservationIds');
    IF expected<>compared THEN RAISE EXCEPTION 'SILVER_COMPARISON_STALE' USING ERRCODE='23514'; END IF;
    actual_state:=target_state; resolved:='{}';
    IF decision='resolve_conflict' THEN
      IF NOT complete_context OR target_state<>'confirmed' OR cardinality(compared)<2
        OR NOT EXISTS (SELECT 1 FROM silver.observations o WHERE o.id=ANY(compared) AND o.state='conflicting')
        OR NOT EXISTS (SELECT 1 FROM silver.observations o WHERE o.id=ANY(compared) AND (o.normalized_value#>>'{}')::numeric=val::numeric) THEN
        RAISE EXCEPTION 'SILVER_RESOLUTION_INVALID' USING ERRCODE='23514'; END IF;
      resolved:=compared;
    ELSIF target_state='confirmed' AND complete_context AND EXISTS (SELECT 1 FROM silver.observations o WHERE o.id=ANY(compared)
      AND o.id IS DISTINCT FROM prior.id AND (o.normalized_value#>>'{}')::numeric<>val::numeric) THEN actual_state:='conflicting'; END IF;
    INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id,supersedes_id,correction_reason,run_id)
      VALUES(subject_id,domain_field,ctx_id,actual_state,source_field,CASE WHEN val IS NOT NULL THEN to_jsonb(val) END,
        ev_id,prior.id,CASE WHEN prior.id IS NOT NULL THEN field_request->>'reason' END,batch.run_id) RETURNING id INTO observation_id;
    INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason,domain_field,intended_state,context_id,
      evidence_id,observation_id,context_evidence,compared_observation_ids,resolved_observation_ids)
      VALUES(review_id,field_key,decision,field_request->>'reason',domain_field,target_state,ctx_id,ev_id,observation_id,context_proof,compared,resolved);
    result_ids:=result_ids || jsonb_build_array(observation_id); observed_count:=observed_count+1;
  END LOOP;
  IF req->>'action' NOT IN ('defer','reject') AND observed_count=0 THEN RAISE EXCEPTION 'SILVER_EMPTY_APPROVAL' USING ERRCODE='23514'; END IF;
  RETURN jsonb_build_object('reviewId',review_id,'reused',false,'observationIds',result_ids);
END $$;
REVOKE ALL ON FUNCTION catalogo_ops.silver_canonical_json(jsonb),catalogo_ops.silver_numeric_layout(jsonb,text,jsonb,bronze.artifacts),
 catalogo_ops.silver_numeric_mapping(text,text),catalogo_ops.silver_numeric_value(text,text),catalogo_ops.silver_numeric_paths(jsonb,jsonb),
 catalogo_ops.silver_numeric_proof(jsonb,jsonb,uuid,jsonb),
 catalogo_ops.silver_numeric_field(jsonb,silver.candidates,silver.candidate_batches,bronze.artifacts,bronze.artifacts)
 FROM PUBLIC,anon,authenticated,service_role,catalogo_api,catalogo_ingest,catalogo_reviewer,catalogo_publisher;
