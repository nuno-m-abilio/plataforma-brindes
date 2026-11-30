# Plataforma de Brindes

Plataforma web de fidelidade (acúmulo e resgate de brindes).
Trabalho final de Gerenciamento de Projeto de Software (9796/1) - UEM.

## Equipe
Eduardo, Nuno, Thiago Calvi, Vitor Lorençone, Leonardo, Thiago Silva

## Pré-requisitos
- Node.js LTS
- MySQL 8.0.16 ou superior, rodando localmente

## Instalação
    cd backend
    npm install
    cp .env.example .env  (preencha com a senha do seu MySQL)
    npm run db:setup      (cria o banco e os dados de teste)

As dependências estão listadas em backend/requirements.txt (o npm usa o package.json).

## Execução
    cd backend
    npm run dev

Acesse http://localhost:3000.  
Teste da API e do banco: http://localhost:3000/api/health

## Acessos de teste (criados pelo db:setup)
- Admin: admin@brindes.local / senha definida em ADMIN_PASSWORD no .env
- Clientes: telefones 5544999990001, 5544999990002, 5544999990003

## Login
- Cliente: informe o telefone, o código de 6 dígitos aparece no terminal do servidor
  (SMS simulado) e, com `DEV_SHOW_OTP=true`, também na resposta da API (`devCode`).
- Admin: e-mail e senha acima. Contrato completo em docs/api.md.

## Testes
    cd backend
    npm run db:setup (os testes usam os dados do seed)
    npm test

## Estrutura
- frontend/ páginas HTML/CSS/JS puro
- backend/ API Node.js + Express + MySQL
- docs/ documentação, contrato da API e convenções

## Limitações

Este é um protótipo. Algumas partes dos requisitos ficaram de fora ou simplificadas:

**Acesso e cadastro**
- Não existe tela de cadastro. O cliente é criado automaticamente quando o telefone aparece em um CSV importado.
- A loja não tem login. Ela só recebe o e-mail do resgate, e quem marca o resgate como "Retirado" é o administrador.

**Serviços externos simulados**
- O SMS não é enviado de verdade, o código aparece no terminal do servidor.
- O e-mail para a loja também é simulado, fica registrado no banco (tabela `email_log`) e no terminal.

**Notificações e registros**
- Se o e-mail para a loja falhar, não há novas tentativas automáticas. O administrador reenvia manualmente pelo painel.
- O registro de atividade do administrador é parcial, guarda apenas importações de CSV e recargas de SMS. Criar ou editar brindes, lojas e status de resgates não é registrado.

**Importação de pontos**
- Se o CSV tiver linhas inválidas, elas são rejeitadas e as válidas são importadas. O requisito pede rejeitar o arquivo inteiro quando ele estiver fora do padrão.
- Compras anteriores a uma certa data não pontuam. Essa data é configurável em `PROGRAM_START_DATE` no `.env`.
- Os pontos são calculados sobre o total gasto acumulado do cliente (1 ponto a cada R$ 100,00), e não compra a compra.

**Fora do escopo do protótipo**
- HTTPS, hospedagem, backup do banco e provedores reais de SMS e e-mail.

**Testes**
- Os testes esperam o banco no estado inicial. Rode `npm run db:setup` antes de `npm test`. Se os dados forem editados à mão, algum teste pode falhar sem que exista um erro no código.