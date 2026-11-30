# Decisões de projeto

| # | Tema | Decisão |
|---|---|---|
| 1 | Clientes novos | Telefone do CSV que não existe na base **cria o cliente automaticamente**, vinculado à loja escolhida na importação. Coluna opcional `nome` no CSV, sem ela, o nome vira `Cliente <telefone>` |
| 2 | Compra abaixo de R$ 100 | Linha **aceita**, soma ao total gasto e pode completar um ponto com compras futuras. Fica gravada em `purchases`, o ledger só ganha movimento quando há pontos novos (o schema proíbe movimento com 0 pontos). Conta em `accepted` |
| 3 | Cálculo de pontos | **Revisada para seguir a RN01:** `FLOOR(total gasto / brlPerPoint)` sobre o total acumulado do cliente, menos os pontos já creditados. Duas compras de R$ 150 rendem 3 pontos. O total fica em `customers.total_spent` e cada compra em `purchases` |
| 4 | Regra de 1 ponto por R$ 100 | Fica só em `config.rules.brlPerPoint`. A chave `points_per_brl_step` foi **removida** de `settings` por ser redundante |
| 5 | Formato do CSV | Colunas `id_transacao, telefone, valor, data` (opcional: `nome`). Aceita separador `,` ou `;`, BOM do Excel, valor com ponto ou vírgula decimal (`250.00`, `250,00`, `1.250,50`) |
| 6 | Data do CSV | Aceita `AAAA-MM-DD` e `DD/MM/AAAA`. Gravada em `point_movements.purchase_date`. O extrato do cliente mostra a data da **importação** |
| 7 | Limites do arquivo | Máximo de **2 MB** e **5.000 linhas**. Erros de upload viram `400 INVALID_CSV` |
| 8 | Extrato | Devolve as **200 movimentações mais recentes**, sem paginação |