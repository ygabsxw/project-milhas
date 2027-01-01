# 06 — Cálculos, comparação e recomendação

## Regras fundamentais

Comparar opções equivalentes: mesmos passageiros, itinerário ou janelas aceitas, cabine, bagagem, conexões e condições relevantes. Diferenciar desembolso imediato, pontos consumidos, valor alternativo, custos adicionais e crédito futuro. Nunca utilizar valores desconhecidos como zero, presumir parceria 1:1, juntar milhas de programas/titulares distintos ou recomendar emissão imediata que depende de bônus futuro.

Valores de moeda em centavos, pontos inteiros, porcentagens em unidade explícita (por exemplo basis points). Usar decimal exato ou aritmética inteira com arredondamento especificado nos regulamentos; converter ao fim. Pontos adquiridos e existentes são separados para evitar dupla contagem. Taxas não aparecem duplicadas quando já inclusas no preço.

## Fórmulas

- Desembolso total = preço em dinheiro + taxas não inclusas + compra dos pontos faltantes + demais despesas necessárias (bagagem, deslocamento obrigatório etc.) para todos os viajantes.
- Custo equivalente = desembolso + soma do valor alternativo dos pontos existentes consumidos. Valoração por milheiro configurável por programa e titular. Uma transferência usa o valor dos pontos de origem uma única vez, não a soma origem/destino.
- Valor obtido por milheiro de resgate = (preço em dinheiro comparável − parcela em dinheiro do resgate e taxas necessárias) × 1.000 / milhas utilizadas. Somente comparar resgate de programa único e milhas positivas.
- Custo efetivo de compra = total desembolsado × 1.000 / total de pontos efetivamente adquiridos (inclui bônus elegível); quando há clube, somar custos obrigatórios e distinguir data de chegada de cada lote.
- Custo de pontos extras em compra bonificada = (preço final da oferta − preço final de alternativa equivalente) × 1.000 / pontos extras positivos. Frete, vendedor, produto e condições equivalentes. Se preços ou pontos forem desconhecidos, não calcular. Evitar inferir que qualquer compra vale a pena só pelo bônus.
- Bônus de transferência: base = resultado da conversão conforme paridade e arredondamento; bônus = benefício da faixa aplicável limitado pelo saldo do teto e regras de elegibilidade. Validar mínimo, múltiplo, exclusões, janela, registro obrigatório, clube/categoria, limite por titular/conta e prazo de crédito. Sem paridade ou elegibilidade conhecida, mostrar cenário condicionado.
- Câmbio: usar valores originais e conversão com taxa, timestamp e fonte autorizada quando disponível. Não misturar moedas não convertidas.
- Histórico do milheiro: persistir observações comparáveis por programa, tipo de campanha, faixa, quantidade, nível e condições. Informar tamanho da amostra e período.

## Motor de estratégias

Entrada: viagem, quotes, perfis/carteiras autorizados, campanhas, preferências, custos configuráveis e dados de crédito/validade. Gerar soluções candidatas:

1. Compra integral em reais.
2. Emissão usando pontos existentes no programa.
3. Pontos + dinheiro conforme produto real.
4. Compra da quantidade faltante, apenas com oferta de aquisição válida, elegível e disponibilidade suficiente; aplicar mínimo/lote/teto.
5. Transferência a partir de saldo disponível do parceiro, com ou sem bonificação elegível.
6. Combinações simples de ida/volta ou titulares, apenas se permitidas e aprovadas nas preferências. Distinguir reservas separadas de bilhete único. Assegurar que o mesmo saldo não é alocado duas vezes.

Cada estratégia deve mostrar custo, pontos consumidos e restantes por titular/programa, taxa, número de lugares, prazo de crédito, passos exigidos, condições, evidência, data de cálculo e riscos. Escopo inicial: enumeração determinística de estratégias simples. Não exigir solução de otimização global antes de entregar o comparador. Caso o conjunto cresça, usar poda ou otimização somente após medir necessidade.

Classificar cenários como executável agora, condicionado a informação, planejável após crédito ou incompatível. Cenário mais barato com dados ausentes ou bônus futuro não pode ultrapassar alternativas viáveis como recomendação executável. Mostrar separadamente os condicionais. Quando o crédito depende de prazo posterior à emissão/expiração, informar incompatibilidade; mesmo crédito antes do fim não garante disponibilidade futura.

## Ranking e histórico de ofertas

- Filtre incompatibilidades confirmadas com preferências. Campos desconhecidos permanecem em uma zona de confirmação. Separar cotações de campanhas e ofertas indicativas.
- Ordenação padrão por custo equivalente entre alternativas comparáveis e viáveis, com duração como desempate ou preferência configurável. Sem avaliação válida do programa, não inventar equivalência; oferecer ordenação de desembolso e pontos por programa.
- Oferecer ordenação por menor desembolso, em reais, por milhas dentro do programa, duração e mais recente. Mostre motivos do destaque. Use uma regra simples explicada ao usuário para evitar um score opaco.
- Histórico: agrupar por rota, tipo de viagem, datas/temporada, antecedência, cabine, bagagem e passageiros equivalentes. Referência inicial: mediana dos menores preços diários comparáveis. Exigir amostra mínima configurável (sugestão, dez dias distintos) antes de calcular percentuais. Quando dados vierem de alertas de queda, rotular “ofertas observadas”. Sem amostra suficiente, comparar apenas com meta, não com preço habitual de mercado. Não inventar previsões.
- Destacar disponibilidade para o grupo somente se provedor confirma quantidade solicitada ou usuário confirmou manualmente. Uma tarifa com menos assentos é pista ou opção separada.

## Cenários de verificação

Todos os valores a seguir são exemplos sintéticos exceto o regulamento histórico explicitamente identificado.

| Caso | Resultado esperado |
| --- | --- |
| 4 passageiros, R$ 8.000 em dinheiro vs. 240.000 milhas existentes + R$ 800, milheiro R$ 20 | R$ 5.600 equivalente, economia R$ 2.400 |
| Mesmo resgate, avaliação R$ 32 | R$ 8.480, dinheiro equivale a R$ 480 a menos |
| Ponto de equilíbrio | R$ 30/milheiro |
| 50 mil milhas compradas por R$ 1.600 com 100% de bônus elegível | 100 mil recebidas, R$ 16/milheiro |
| Loja A R$ 9.000/9.000 pontos e B R$ 9.300/74.400 pontos | R$ 4,59 por milheiro adicional após arredondar |
| Transferência 50 mil, paridade 1:1, 100% bônus | 50 mil base e 50 mil bônus; disponibilidade conforme prazos |
| Mesma transferência com teto restante 20 mil | 70 mil total, se regra de teto limitar bônus dessa forma |
| 4 passageiros buscados, preço confirmado para 1 | Pista, não opção confirmada para o grupo |
| Quota esgotada, cotação parcial sem taxas | Sem nova API; total parcial explícito |
| Dois titulares com 30 mil cada, emissão 60 mil | Incompatível sem regra/autorização de combinação válida |
| Oferta em USD sem câmbio ou bagagem desconhecida | Mostrar campos ausentes; não classificar como total BRL confirmado |
| Pontos faltantes comprados por R$ 500, taxas R$ 100, pontos existentes consumidos avaliados em R$ 200 | R$ 600 desembolso e R$ 800 equivalente |

### Caso de campanha real encerrada

[Smiles, 28 a 30/12/2026](https://www.smiles.com.br/portal/campanhas/bancos-28-12-2026). Faixa 80% para Clube Smiles ou Magno/Diamante elegíveis, 40% para demais clientes elegíveis, exclusão de Esfera, cadastro obrigatório, limite de 300 mil milhas bônus por CPF/Conta Família, crédito até 14/01/2027 e validade de 12 meses do bônus. Para 50 mil pontos elegíveis e paridade hipotética de 1:1, 90 mil ou 70 mil pontos após crédito; Esfera sem bônus. Testar interpretação com snapshot sintético desses campos. Após 30/12, campanha expirada mesmo com crédito pendente. Não testar participante real nem coletar CPF.
