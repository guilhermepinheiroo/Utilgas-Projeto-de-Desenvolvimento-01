# Área administrativa: configurações e aprovação de acesso

## Intenção

Disponibilizar uma área administrativa integrada ao visual atual do UtilGás para que administradores possam controlar o preço de referência do Gás do Povo, gerenciar regiões e taxas de entrega e decidir quem pode acessar o sistema. As três áreas devem ficar separadas por abas, acessíveis pelo perfil “Administrador” no rodapé da barra lateral.

O preço normal de venda do produto, o valor devido pelo cliente e o valor recebido da Caixa são conceitos distintos. A implementação não deve misturá-los.

## Objetivos

- Permitir que um admin configure o valor de referência por recarga P13 do Gás do Povo sem alterar o preço normal do produto.
- Usar o valor de referência vigente quando uma venda é registrada com Gás do Povo e mostrar o recebível da Caixa separado do valor devido pelo cliente.
- Permitir criar, editar e desativar regiões e ajustar suas taxas de entrega.
- Impedir novas vendas de atendimento que usem endereços vinculados a regiões desativadas; o endereço poderá ser corrigido na área Clientes já existente.
- Permitir cadastro com nome, e-mail e senha, deixando o usuário sem acesso até decisão administrativa.
- Restringir a área administrativa e todas as operações de escrita correspondentes a admins, tanto no front-end quanto na API.

## Fora de escopo

- Alterar o preço normal de venda dos produtos no fluxo de Gás do Povo.
- Criar uma segunda interface de edição de endereços dentro da área administrativa.
- Conceder papel de admin a partir de uma solicitação de cadastro.
- Enviar e-mails ou notificações externas sobre cadastro, aprovação ou recusa.
- Apagar regiões que possam estar vinculadas a endereços ou histórico de vendas.

## Organização e estilo da interface

- Manter o menu, cores, tipografia, cartões e botões existentes no UtilGás.
- Tornar o rótulo “Administrador” no perfil inferior da barra lateral um link para `/admin`, somente para perfis admin.
- Criar uma página administrativa protegida com três abas, nesta ordem:
  1. **Aprovações**
  2. **Gás do Povo**
  3. **Taxas de entrega**
- Usuários não-admin que tentem abrir a rota diretamente devem ser redirecionados para uma tela permitida.
- As rotas de escrita administrativa devem verificar o papel no back-end; esconder links ou botões no front-end não é controle de acesso suficiente.

## Aprovações de acesso

### Cadastro e acesso pendente

- Disponibilizar cadastro com nome completo obrigatório, e-mail e senha.
- O cadastro cria uma conta de autenticação e um perfil de acesso pendente, mas não cria uma sessão utilizável.
- Enquanto pendente, o usuário não acessa páginas protegidas nem endpoints da aplicação.
- Exibir uma mensagem clara informando que o cadastro foi recebido e que é necessário aguardar a liberação de um administrador.
- A criação automática de perfil deve deixar novos cadastros pendentes sem desativar os perfis existentes.

### Decisão administrativa

- Listar solicitações pendentes com nome, e-mail e data da solicitação.
- **Aceitar** ativa o perfil como `operador`. O papel `admin` não pode ser atribuído pelo formulário de aprovação.
- **Recusar** mantém a conta e o registro da solicitação, sem acesso ao sistema.
- Solicitações recusadas permanecem consultáveis. O admin pode reabrir a mesma solicitação, que volta à fila de pendentes; não é criada outra conta para o mesmo e-mail.
- Exibir mensagens adequadas para perfil pendente ou recusado. Reabrir não concede acesso: a conta continua bloqueada até ser aprovada.

## Preço de referência do Gás do Povo

- Manter o preço normal do produto (`produtos.preco`) independente do preço de referência da Caixa.
- A aba deve permitir cadastrar uma nova vigência com valor e data inicial, além de consultar o histórico. Novas vigências devem ser adicionadas sem sobrescrever o histórico. A data inicial deve vir preenchida com a data atual; o admin pode escolher hoje ou uma data futura, nunca uma data passada.
- Usar a tabela e o cálculo histórico existentes para o valor de referência; o valor aplicável a uma recarga é o que estava vigente na data da venda.
- O valor configurado é por P13 elegível e deve ser multiplicado pela quantidade subsidiada. A regra de elegibilidade continua limitada a P13; outros itens seguem as regras de cobrança atuais.
- Nas vendas de **Atendimento** e **Portaria**, selecionar Gás do Povo deve exibir para o P13 o valor de referência configurado; selecionar PIX continua exibindo/cobrando o preço normal do produto.
- Operadores podem consultar somente o preço vigente necessário para registrar/visualizar uma venda; histórico e operações de configuração continuam administrativos.

### Separação por pagador na venda

Exemplo: preço de venda no PIX de R$ 120,00, valor de referência da Caixa de R$ 109,00 e taxa de entrega de R$ 5,00:

- No PIX, o cliente paga R$ 120,00 pelo produto (mais entrega, quando aplicável).
- No Gás do Povo, a cobrança do P13 elegível ao cliente é R$ 0,00; o cliente ainda paga itens não subsidiados e a taxa de entrega aplicável.
- O recebível da Caixa é mostrado em separado como R$ 109,00 por unidade P13, multiplicado pela quantidade.
- Apresentar na revisão/recibo e nos detalhes da venda os valores do cliente e da Caixa identificados por pagador.
- Preservar o significado atual dos totais de venda e dashboards como valores devidos pelo cliente. Não somar o recebível da Caixa nesses totais; mantê-lo separado no relatório de recebíveis do Gás do Povo existente.
- O servidor é a fonte de verdade para o preço usado ao registrar a venda; não aceitar do front-end um preço de Caixa arbitrário.

## Regiões e taxas de entrega

- A aba deve listar regiões ativas e inativas, sua taxa, e oferecer criação, edição e ativação/desativação.
- A criação requer nome e taxa. Nomes continuam únicos; taxas seguem a restrição de não negativas.
- Desativar é reversível e preserva a linha de região e seu histórico; não oferecer exclusão física.
- Regiões inativas não devem ser oferecidas ao cadastrar ou editar endereços.
- Uma nova venda de atendimento cujo endereço ainda aponte para região inativa deve ser rejeitada no servidor, mesmo se a tela tentar enviá-la. A resposta deve explicar que o endereço precisa ser atualizado.
- Para corrigir endereço existente, usar a edição atual na área **Clientes**; não adicionar edição de cliente/endereço na aba administrativa.
- Editar uma taxa afeta novas vendas. Vendas registradas conservam a taxa que foi gravada no momento da compra.
- A leitura de regiões ativas continua disponível aos operadores para cadastro e atendimento; somente admins podem criar, editar ou desativar regiões.

## Segurança e autorização

- Rotas de aprovação, preço de referência/histórico e gravação de regiões exigem `require_admin`.
- Cadastro público só pode criar perfil pendente; não pode escolher papel, ativar o próprio perfil nem alterar preços/regiões.
- Login e recuperação de sessão devem negar perfis pendentes ou recusados sem entregar token de aplicação.
- Todas as rotas operacionais continuam verificando perfil ativo no servidor.
- Respostas de login devem distinguir pendente e recusado com mensagens acionáveis, mantendo ambas como acesso negado (`403`). Um e-mail já associado a uma conta não deve criar uma segunda identidade nem revelar o estado interno da conta pela resposta pública de cadastro.

## Critérios de aceite

1. Um operador não vê o link/página administrativa e recebe `403` ao chamar diretamente endpoints administrativos.
2. Um cadastro novo aparece pendente para o admin; antes da aprovação, login e rotas protegidas não dão acesso e a tela informa que deve aguardar.
3. Admin aprova como operador, recusa mantendo o registro, e reabre um registro recusado como pendente.
4. Alterar o valor de referência não altera o preço de venda do produto nem os registros históricos de vigência.
5. Em vendas Gás do Povo, o resumo e detalhes mostram separadamente o valor devido pelo cliente e o recebível da Caixa; vendas PIX continuam usando o preço normal.
6. Admin consegue criar e editar taxas e desativar/reativar regiões. Operadores não conseguem executar essas alterações pela API.
7. Uma região desativada não aparece em novas seleções de endereço e uma venda com endereço ainda associado a ela falha no servidor com mensagem acionável.
8. Alterar uma taxa/região não modifica os valores já registrados em vendas anteriores.

## Decisões de implementação deixadas ao construtor

- Reutilizar os serviços, schemas, componentes de formulário, modal de confirmação e testes existentes.
- Preservar os perfis existentes como ativos durante a migration; somente novos cadastros começam pendentes.
- Usar a política de senha já configurada no Supabase Auth, sem criar regras paralelas no front-end.
- Usar vigências para mudanças atuais/futuras do preço de referência e adicionar novas vigências em vez de reescrever preços históricos pela tela.
- Atualizar a função transacional de venda no banco para calcular o valor da Caixa com base na vigência do servidor e persistir a separação por pagador sem confiar em preços enviados pelo navegador.
- Atualizar mensagens e tipos do front-end/back-end diretamente afetados, incluindo fluxos de login, venda, detalhes e recebíveis.
- Cobrir autorização, aprovação/recusa/reabertura, cálculo por pagador, vigência de preços, gestão de regiões e bloqueio de vendas com regiões inativas com testes focados.
