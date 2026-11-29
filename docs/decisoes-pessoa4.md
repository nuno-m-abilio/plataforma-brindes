# Decisões de projeto - Banco de dados e módulo de pontos (Pessoa 4)

## Decisões do grupo

| # | Tema | Decisão |
|---|---|---|
| 1 | Clientes novos | Telefone do CSV que não existe na base **cria o cliente automaticamente**, vinculado à loja escolhida na importação. Coluna opcional `nome` no CSV; sem ela, o nome vira `Cliente <telefone>` |
| 2 | Compra abaixo de R$ 100 | Linha **aceita sem gerar pontos** (não cria movimento no ledger, porque o schema proíbe movimento com 0 pontos). Conta em `accepted` |
| 3 | Cálculo de pontos | `FLOOR(valor / brlPerPoint)` **por linha**. Limitação conhecida: o resto de cada compra se perde (duas compras de R$ 150 rendem 1 + 1 pontos, não 3) |
| 4 | Regra de 1 ponto por R$ 100 | Fica só em `config.rules.brlPerPoint`. A chave `points_per_brl_step` foi **removida** de `settings` por ser redundante |
| 5 | Formato do CSV | Colunas `id_transacao, telefone, valor, data` (opcional: `nome`). Aceita separador `,` ou `;`, BOM do Excel, valor com ponto ou vírgula decimal (`250.00`, `250,00`, `1.250,50`) |
| 6 | Data do CSV | Aceita `AAAA-MM-DD` e `DD/MM/AAAA`. Gravada em `point_movements.purchase_date`. O extrato do cliente mostra a data da **importação** |
| 7 | Limites do arquivo | Máximo de **2 MB** e **5.000 linhas**. Erros de upload viram `400 INVALID_CSV` |
| 8 | Extrato | Devolve as **200 movimentações mais recentes**, sem paginação |
| 9 | Auditoria | Script `npm run db:audit` compara saldo em cache com a soma do ledger |
| 10 | Divisão dos endpoints | Pessoa 4: `/admin/customers` e `/admin/customers/:id/history`. Pessoa 3: `/stores`, `/admin/stores` e `/admin/customers/:id/redemptions` |

## Decisões técnicas minhas (derivadas das anteriores)

- O campo `type` do extrato devolve o valor do banco (`CREDIT_IMPORT`, `DEBIT_REDEMPTION`, `REFUND_REDEMPTION`, `ADJUSTMENT`). O `api.md` dizia `CREDIT_PURCHASE`, e será corrigido. O front não lê esse campo.
- O campo `description` do extrato não existe no banco e é montado na consulta: "Compra importada - <loja>", "Resgate: <brinde>", "Estorno de resgate: <brinde>" e "Ajuste de pontos".
- Unicidade da transação financeira é por **(loja, id_transacao)**, não global, porque lojas diferentes podem repetir o mesmo código.
- O arquivo CSV é rejeitado se o mesmo conteúdo (SHA-256) já foi importado, **independente da loja** (`409 DUPLICATE_FILE`).
- Linhas sem pontos (decisão 2) não gravam `id_transacao`, então reenviar a mesma linha em outro arquivo não é detectado. Como ela vale 0 pontos, não há prejuízo.
- Número de linha nos erros segue a planilha: o cabeçalho é a linha 1 e o primeiro dado é a linha 2.
- A importação roda em **uma transação**: se algo inesperado falhar, nada é gravado, inclusive o hash do arquivo, e o arquivo pode ser reenviado.

## Mudanças no schema (todos precisam rodar `npm run db:setup` de novo)

| Tabela | Mudança | Motivo |
|---|---|---|
| `stores` | `city` (nova), `email` ampliado para 500 caracteres | Telas de lojas, brindes e importação; vários e-mails separados por vírgula |
| `customers` | `updated_at` (nova, atualiza sozinha) | Tela do cliente mostra "atualizado em" |
| `rewards` | `store_id` (nova, obrigatória), `image_url` ampliado | Brinde pertence a uma loja; URLs de imagem longas |
| `import_batches` | `store_id` (nova, obrigatória) | Histórico mostra a loja de cada importação |
| `point_movements` | `store_id` e `purchase_date` (novas); unicidade passa a ser `(store_id, external_id)` | Decisão de unicidade por loja; guarda a data do CSV |
| `email_log` | `status` (`ENVIADO` ou `FALHA`) | Tela de resgates mostra "Falha" e "Reenviar" |
| `settings` | Removida `points_per_brl_step` | Redundante com `config.rules.brlPerPoint` |

## Pontos para alinhar com os colegas

- **Pessoa 3:** a loja do resgate agora vem de `rewards.store_id` (o brinde pertence a uma loja). Não usar `customers.store_id`. Além disso, `email_log.status` é dela: gravar `ENVIADO` ou `FALHA`.
- **Pessoa 2:** o `normalizePhone` do auth só tira os não-dígitos. O CSV prepende `55` quando o telefone tem 10 ou 11 dígitos (DDD + número). Se o cliente digitar o telefone sem `55` no login, o auth não encontra o cadastro. Sugestão: aplicar a mesma regra no auth (se tiver 10 ou 11 dígitos, prepender `55`).
- **Pessoa 3:** `/stores`, `/admin/stores` e `/admin/customers/:id/redemptions` ainda não existem no `app.js` e precisam ser registrados.

## Decisões da implementação (leva 2)

- **Valor com separador:** separador seguido de 1-2 dígitos é decimal; seguido de exatamente 3 dígitos é milhar (`1.250` = R$ 1.250,00; `1,250` também). Cálculo em centavos inteiros, sem ponto flutuante.
- **Cliente criado até em compra sem pontos:** a linha de menos de R$ 100 com telefone novo cria o cliente (0 pontos), coerente com a decisão 1.
- **Lote sem nenhuma linha aceita não é gravado**, para o arquivo poder ser reenviado depois de corrigido (o hash não fica "queimado").
- **Cliente inativo:** linha rejeitada com o motivo "Cliente inativo".
- **Maiúsculas no id_transacao:** `TX1` e `tx1` são o mesmo ID (a collation do MySQL já os trata assim).
- **Codificação:** UTF-8; se o arquivo não for UTF-8 válido (CSV "ANSI" do Excel), lê como latin1.
- **Loja inativa** não pode ser escolhida na importação (`400 INVALID_STORE`).
- **Resposta da importação** tem dois campos extras (`pointsGranted`, `customersCreated`).
- **Limite do arquivo de 2 MB e de 5.000 linhas** ficam em `config.rules`, junto com os limites do extrato (200) e do histórico de lotes (100).