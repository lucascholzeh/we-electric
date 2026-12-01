# Revisão funcional independente — host documental

PASS: nenhum finding CRITICAL/IMPORTANT identificado no escopo delimitado.
Escopo: adaptador Fiat e host de preparo/cadastro, linhagem compartilhada, persistência, show/review, repositórios, runtime e CLI; sem revisão SQL.
Versões: `fiat-firecrawl-pdf-candidates@1`, `fiat-firecrawl-pdf-text-candidates-v1`, política `fiat-manufacturer-documentary-v1`, manifesto v1.
Conferidos contrato/reuso e qualidade Fiat fechados; seleção pelas duas extrações pinadas, quatro candidatos, 67 campos cada, domínio/identidade nulos e somente defer/reject com motivo.
Preparo reproduz manifesto sem depender de registro; cadastro reproduz bytes/cadeia/saída antes da chamada exclusiva do revisor.
Staging/show/review exigem manifesto registrado idêntico e autoridade Bronze vigente; troca de política, ordinal, saída, relatório ou execução cancelada bloqueia a rota.
O reaproveitamento da verificação Toyota conserva o wrapper fechado e as verificações da cadeia; não há seleção por política fornecida pelo operador.
Evidências informadas pelo root: 53 testes puros, 60 host, 111 regressões PASS; replay privado das duas fichas e negativos de revogação/corrupção PASS. Não repetidos nesta revisão.
Método: leitura estática independente do código relevante e testes; sem DB, API, operação paga ou execução do verificador SQL. Não atesta resultado operacional da migração.
SHA256 dos arquivos revisados, caminhos relativos a `we-electric-data/`:
`src/catalogo/extraction/fiatPdf.js` — `470ea16dc3414a994748271d4552f47eb8c28f408c2a303143948426d9e7d3f8`
`src/catalogo/candidates/documentary.js` — `3634334691b1bb9a17c47787909dc31264ad1ab7f7a6ab7c93eaed2f2f6d0f76`
`src/catalogo/candidates/fiatSource.js` — `89eec0cc24219fbf8a395557c89bf108aa977683a6027d0a38838669c6bd84e1`
`src/catalogo/candidates/toyotaSource.js` — `281df1547b6fd9081f980e97690de6ae9fea3c44da3052c9f44546b6e399025d`
`src/catalogo/candidates/contract.js` — `076e7985f71e9dcebd521849f344dead53e240b5334fba9c6cd08907bd1f2bb8`
`src/catalogo/candidates/persist.js` — `385aea89c6e234e1126c13e7e315d944f19f20812a13c0af9a5865b722794ab5`
`src/catalogo/candidates/review.js` — `65f18887652942531e8e567d8cea79adfdf5086df1f790e70ca3b60d3f26b66e`
`src/catalogo/candidates/runtime.js` — `5e9d97043f109c0d569fa649729c4ba0d392a7d769a86fd391da9dcb570536f9`
`src/catalogo/candidateRepository.js` — `c686ef0f1769decb33992750ba1062832f8943581e92e5839664ac0026307d84`
`src/catalogo/silverReviewRepository.js` — `4fdc7bbbdfc2c9fac95e78af0a0b6d17ce01d26d3b04498cac5fa0812aa20082`
`src/catalogo/runtime.js` — `9257474ade9232d341ad512d59246d93480241cf55a32a2cba3cdf5b63d7187c`
`scripts/catalogo-local.mjs` — `65e6e939eaacaf5b4b277dc97ef1350359a4875df45bfd6df5785c5c8f07b8cf`
