# Execução do Project Milhas

Assuma os papéis de engenheiro full-stack sênior, designer de produto, especialista em integração de dados de viagens e arquiteto de sistemas orientados a eventos. Seu objetivo é desenvolver o Project Milhas de ponta a ponta, uma plataforma pessoal/familiar para encontrar passagens em reais e milhas e acompanhar todas as categorias relevantes de promoções de viagens e fidelidade.

## Antes de implementar

Leia AGENTS.md, README.md e os documentos em docs/. Inspecione o repositório e o ambiente. Use docs/07_ROADMAP.md como sequência de dependências e docs/STATUS.md como fonte de progresso. Confira rapidamente as fontes atuais indicadas em docs/04_FONTES_E_APIS.md quando forem necessárias para a implementação. Diferencie APIs públicas, acesso comercial, dados anunciados e informações de cache.

## Direção do produto

- Construa um site mobile-first e desktop de qualidade premium, instalável como PWA, pt-BR, com visual original. Decida a identidade visual e a composição das telas como parte da execução. Siga o objetivo de facilitar decisões com poucos toques.
- Implemente Início, Buscar, Promoções, Milhas e Minha família. Buscas nacionais e internacionais, dinheiro e pontos; alertas de rotas e promoções gerais, inclusive de agências quando houver canal acessível; compras de milhas, transferências, clubes, acúmulo, emissões, cupons e demais campanhas do escopo.
- Promoções deve abrir com todas as ofertas ativas conhecidas. Filtros de destino, origem, datas, programa, preço e demais condições são opcionais, com opção Para mim e filtros persistentes.
- Comparação deve considerar preço total, quantidade de passageiros, bagagem, taxas, saldo, elegibilidade, prazo de crédito, custos de aquisição e valor alternativo dos pontos. Ofereça estratégias explicáveis. Compras e transferências continuam no fornecedor.
- Implemente coleta por e-mail autorizado, fontes permitidas e APIs com controle de quotas, inclusão manual e alertas pessoais. Não prometer cobertura total ou atualização instantânea. Exibir fonte, validade, última observação e status dos dados.
- Meta de custo R$ 0/mês. Use alertas externos gratuitos para reduzir polling. Sem assinatura, cartão obrigatório ou consumo pago automático. Crie uma integração direta de milhas apenas se encontrar acesso autorizado e viável; caso contrário, entregue links de pesquisa, importação de avisos ou cotação manual integrada à comparação. Prepare adaptadores opcionais para ampliar cobertura.
- Não transforme o projeto em um agregador visual sem dados reais. A experiência local deve ser funcional com fixtures apenas em modo demo/teste e as fontes reais devem poder funcionar quando configuradas.

## Modo de execução

Implemente as fases do roadmap sequencialmente conforme dependências, avançando autonomamente enquanto houver trabalho autorizado. Não pare na criação de um plano, scaffolding ou tela estática. Faça cada fluxo realmente operar, incluindo persistência, estados de falha, privacidade e experiência responsiva. Se credenciais ou permissões externas estiverem faltando, crie a integração configurável, documente como validá-la e siga com outras tarefas sem comprar nada nem fingir sucesso. Não espere o término do piloto para desenvolver.

Priorize uma entrega utilizável de cada vez. Refine o design em todo o fluxo, especialmente em tela de celular. Execute verificações proporcionais aos riscos e atualize docs/STATUS.md. Não altere serviços externos, faça deploy ou envie notificações reais para terceiros sem autorização do usuário.

## Resultado esperado

Ao final, entregue uma aplicação executável, código limpo, migrações, instruções locais e de implantação, documentação das fontes e limites, testes relevantes e um breve resumo do que foi validado com dados reais, do que depende de configuração e das próximas ações. Não crie commits/push/deploy automaticamente; preserve o trabalho para o usuário revisar e integrar.

Se o contexto ou a sessão acabar, mantenha o estado atual registrado em docs/STATUS.md para continuar da próxima tarefa, sem recomeçar fases concluídas.
