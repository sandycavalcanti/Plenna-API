import { z } from 'zod';
import { saidaPeriodoSchema, saidaCompraSchema } from '../analise/analise.schemas.js';

const recommendationSchema = z.object({
  codigo: z.enum([
    'REVISAR_LIMITE_INDIVIDUAL', 'ACOMPANHAR_ORCAMENTO_EXCEDIDO',
    'CONCENTRACAO_CATEGORIA', 'FREQUENCIA_ELEVADA', 'COMPARACAO_POSITIVA',
    'REVISAR_COMPRAS_IMPULSIVAS', 'ATENCAO_META', 'COMPROMISSO_RECORRENTE',
  ]),
  titulo: z.string(), mensagem: z.string(), prioridade: z.number().int().positive(),
  referencias: z.array(z.string().min(1)).min(1), limitacoes: z.array(z.string()),
}).strict();
export const resultadoRecomendacoesSchema = z.object({
  versaoContrato: z.literal(1), versaoRegras: z.literal('financeiras-1'),
  estado: z.enum(['COM_RECOMENDACOES', 'SEM_RECOMENDACOES_ELEGIVEIS']),
  acao: z.enum(['RECOMENDAR', 'NENHUMA_ACAO']),
  recomendacoes: z.array(recommendationSchema).max(10), regrasDesativadas: z.array(z.string()),
}).strict();
type Recommendation = z.infer<typeof recommendationSchema>;
export type RecommendationContext = {
  comprasImpulsivas?: { quantidade: number; valorConhecido: number | null };
  metas?: Array<{ id: number; titulo: string; valor: number; concluida: boolean; data: Date | null }>;
  recorrencias?: Array<{ id: number; proximaOcorrencia: string | null; valorMensalConhecido: number | null }>;
  enableExpandedRules?: boolean;
  maxCandidates?: number;
};
const sorted = (values: string[]) => [...new Set(values)].sort();

/** Pure consumer of descriptive analysis v1. Invalid contracts throw; empty success is explicit.
 * No money calculation, behavioral evaluation, clock, I/O or Android dependency.
 */
export function recomendar(raw: unknown, context: RecommendationContext = {}) {
  const input = z.union([saidaPeriodoSchema, saidaCompraSchema]).parse(raw);
  const recommendations: Recommendation[] = [];
  const expanded = context.enableExpandedRules === true;
  const purchaseEvidence = (id: number) => input.evidencias.find(e => e.codigo === `COMPRA_${id}` && e.natureza !== 'DESCONHECIDO' && e.referencias.includes(`compra:${id}`));
  if (input.escopo === 'PERIODO') {
    const { financeiro, orcamento, limiteIndividual } = input.indicadores;
    const budgetEvidence = input.evidencias.find(e => e.codigo === 'ORCAMENTO_MENSAL' && e.natureza === 'DECLARADO' && e.referencias.some(r => r.length > 0));
    const knownEvidence = input.evidencias.filter(e => /^COMPRA_\d+$/.test(e.codigo) && e.natureza !== 'DESCONHECIDO' && e.referencias.some(r => /^compra:\d+$/.test(r)));
    // A proven lower bound above budget remains true with missing values/coverage.
    // State comes from financeiro.ts; do not recompute the financial result here.
    if (financeiro.estadoOrcamento === 'EXCEDIDO' && orcamento.estadoNoUniversoObservado === 'EXCEDIDO' && orcamento.disponibilidade !== 'INDISPONIVEL' && financeiro.orcamentoMensal !== null && financeiro.orcamentoMensal > 0 && financeiro.comprasComValor > 0 && budgetEvidence && knownEvidence.length > 0) {
      const current = orcamento.vigencia === 'ATUAL_SEM_HISTORICO';
      recommendations.push({
        codigo: 'ACOMPANHAR_ORCAMENTO_EXCEDIDO', prioridade: 1, titulo: 'Como está seu orçamento?',
        mensagem: current
          ? 'O total conhecido das compras deste período ultrapassa seu orçamento mensal atual. Que tal revisar o planejamento das próximas compras?'
          : 'O total conhecido das compras ultrapassa o orçamento informado para este período. Que tal revisar o planejamento das próximas compras?',
        referencias: sorted([...budgetEvidence.referencias, ...knownEvidence.flatMap(e => e.referencias)]),
        limitacoes: sorted([...input.limitacoes, ...(financeiro.qualidade === 'PARCIAL' || orcamento.disponibilidade === 'PARCIAL' ? ['TOTAL_CONHECIDO_NAO_REPRESENTA_CONSUMO_COMPLETO'] : [])]),
      });
    }
    const limitEvidence = input.evidencias.find(e => e.codigo === 'LIMITE_INDIVIDUAL' && e.natureza === 'DECLARADO' && e.referencias.some(r => r.length > 0));
    const excessEvidence = limiteIndividual.desvios.filter(d => d.excessoCentavos > 0).map(d => purchaseEvidence(d.compraId)).filter(e => e !== undefined);
    if (limiteIndividual.disponibilidade !== 'INDISPONIVEL' && limiteIndividual.limiteCentavos !== null && limiteIndividual.limiteCentavos > 0 && limitEvidence && excessEvidence.length > 0) {
      recommendations.push({
        codigo: 'REVISAR_LIMITE_INDIVIDUAL', prioridade: 2, titulo: 'Seu limite ainda faz sentido?',
        mensagem: limiteIndividual.vigencia === 'ATUAL_SEM_HISTORICO'
          ? 'Há compras neste período com valor conhecido acima do seu limite atual. Esse valor ainda combina com seu planejamento?'
          : 'Há compras com valor conhecido acima do limite informado para este período. Que tal revisar seu planejamento para as próximas compras?',
        referencias: sorted([...limitEvidence.referencias, ...excessEvidence.flatMap(e => e.referencias)]),
        limitacoes: sorted([...input.limitacoes, ...(limiteIndividual.disponibilidade === 'PARCIAL' ? ['COMPARACAO_RESTRITA_A_COMPRAS_COM_EVIDENCIA'] : [])]),
      });
    }
    const category = [...input.indicadores.categorias.grupos]
      .sort((a, b) => b.participacao - a.participacao || a.categoriaId - b.categoriaId)[0];
    if (expanded && category && input.indicadores.categorias.disponibilidade !== 'INDISPONIVEL' && category.compras >= 3 && category.participacao >= 0.6) {
      recommendations.push({
        codigo: 'CONCENTRACAO_CATEGORIA', prioridade: 3, titulo: 'Uma categoria em destaque',
        mensagem: 'Entre as compras categorizadas neste período, uma categoria aparece com frequência. Como ela se encaixa nas suas prioridades?',
        referencias: [`categoria:${category.categoriaId}`, `compras:${category.compras}`],
        limitacoes: sorted([...input.limitacoes, ...(input.indicadores.categorias.disponibilidade === 'PARCIAL' ? ['CATEGORIAS_COM_COBERTURA_PARCIAL'] : [])]),
      });
    }
    if (expanded && input.indicadores.frequencia.disponibilidade !== 'INDISPONIVEL' && input.indicadores.frequencia.compras >= 10 && input.indicadores.frequencia.comprasPorDia >= 0.5) {
      recommendations.push({
        codigo: 'FREQUENCIA_ELEVADA', prioridade: 4, titulo: 'Como foi seu ritmo de compras?',
        mensagem: 'Você registrou compras com frequência neste período. Que tal reservar um momento da semana para revê-las?',
        referencias: [`compras:${input.indicadores.frequencia.compras}`], limitacoes: sorted(input.limitacoes),
      });
    }
    if (expanded && input.indicadores.comparacao.disponibilidade === 'DISPONIVEL' && input.indicadores.comparacao.diferenca !== null && input.indicadores.comparacao.diferenca < 0) {
      recommendations.push({
        codigo: 'COMPARACAO_POSITIVA', prioridade: 5, titulo: 'Menos compras registradas',
        mensagem: 'O período tem menos compras registradas que o intervalo anterior comparável. Use esse dado como referência para acompanhar seus planos.',
        referencias: [`periodo:${input.periodo}`, `periodo-anterior:${input.indicadores.comparacao.periodoAnterior}`], limitacoes: sorted(input.limitacoes),
      });
    }
    if (expanded && context.comprasImpulsivas && context.comprasImpulsivas.quantidade > 0) {
      recommendations.push({
        codigo: 'REVISAR_COMPRAS_IMPULSIVAS', prioridade: 2, titulo: 'Reveja suas compras classificadas',
        mensagem: 'Há compras marcadas como impulsivas neste período. O que ajudaria a decidir com mais calma da próxima vez?',
        referencias: [`compras-impulsivas:${context.comprasImpulsivas.quantidade}`], limitacoes: sorted([...input.limitacoes, 'CLASSIFICACAO_FORNECIDA_PELO_USUARIO_OU_FLUXO_EXISTENTE']),
      });
    }
    const metaAberta = context.metas?.find((meta) => !meta.concluida && meta.valor > 0);
    if (expanded && metaAberta) {
      recommendations.push({
        codigo: 'ATENCAO_META', prioridade: 4, titulo: 'Sua meta segue em andamento',
        mensagem: `Como as próximas compras podem se encaixar no plano para a meta “${metaAberta.titulo.slice(0, 60)}”?`,
        referencias: [`meta:${metaAberta.id}`], limitacoes: sorted([...input.limitacoes, 'PROGRESSO_MONETARIO_DA_META_NAO_DISPONIVEL_NESTE_CONTRATO']),
      });
    }
    const recurring = context.recorrencias?.find((item) => item.valorMensalConhecido !== null && item.valorMensalConhecido > 0);
    if (expanded && recurring) {
      recommendations.push({
        codigo: 'COMPROMISSO_RECORRENTE', prioridade: 4, titulo: 'Planeje uma despesa recorrente',
        mensagem: 'Você tem uma despesa recorrente com valor estimado. Que tal reservar espaço para ela no seu planejamento?',
        referencias: [`recorrencia:${recurring.id}`], limitacoes: sorted([...input.limitacoes, 'VALOR_RECORRENTE_ESTIMADO_PELOS_ITENS_ATIVOS']),
      });
    }
  } else {
    const evidence = purchaseEvidence(input.compraId);
    // Per-purchase v1 embeds the limit reference in purchase evidence, without
    // a structured validity field: wording conservatively always says current.
    if (input.elegivel && input.disponibilidadeValor === 'DISPONIVEL' && input.valorLiquidoCentavos !== null && input.excessoLimiteCentavos !== null && input.excessoLimiteCentavos > 0 && evidence && evidence.referencias.some(r => r !== `compra:${input.compraId}`)) {
      recommendations.push({ codigo: 'REVISAR_LIMITE_INDIVIDUAL', prioridade: 2, titulo: 'Esta compra ficou acima da referência',
        mensagem: 'O valor registrado supera o limite usado nesta análise. Use essa referência para refletir sobre as próximas compras.',
        referencias: sorted(evidence.referencias), limitacoes: sorted([...input.limitacoes, 'VIGENCIA_DO_LIMITE_NAO_COMPROVADA_NESTE_CONTRATO']) });
    }
  }
  recommendations.sort((a, b) => a.prioridade - b.prioridade || a.codigo.localeCompare(b.codigo));
  return resultadoRecomendacoesSchema.parse({
    versaoContrato: 1, versaoRegras: 'financeiras-1', estado: recommendations.length ? 'COM_RECOMENDACOES' : 'SEM_RECOMENDACOES_ELEGIVEIS', acao: recommendations.length ? 'RECOMENDAR' : 'NENHUMA_ACAO',
    recomendacoes: recommendations.slice(0, context.maxCandidates ?? 3),
    regrasDesativadas: [
      'DIAGNOSTICO_PSICOLOGICO',
      'CAUSALIDADE_NAO_COMPROVADA',
      ...(expanded ? [] : ['CONCENTRACAO_CATEGORIA_SEM_PARAMETROS_APROVADOS']),
      'APROXIMACAO_ORCAMENTO_SEM_PARAMETRO_APROVADO',
    ],
  });
}
