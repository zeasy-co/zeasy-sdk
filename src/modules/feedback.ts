import type { Transport } from '../transport';
import type { FeedbackReason, FeedbackScore, ProblemCategory } from '../types';

export function feedbackModule(transport: Transport, session?: string) {
  return {
    /** Avaliação do pedido: `great` exige `reasons`; `comment` só vale para `poor`. */
    async rate(orderId: string, score: FeedbackScore, extra: { reasons?: FeedbackReason[]; comment?: string } = {}): Promise<{ message: string }> {
      const response = await transport.request<{ success: true; message: string }>({
        method: 'POST',
        path: `/api/v1/ordering/orders/${encodeURIComponent(orderId)}/feedback/`,
        body: { score, ...extra },
        session,
      });
      return { message: response.message };
    },

    /** Relato de problema da loja; `message` de 10 a 2000 caracteres. */
    async reportProblem(report: { category: ProblemCategory; message: string; screen?: string }): Promise<{ message: string }> {
      const response = await transport.request<{ success: true; message: string }>({ method: 'POST', path: '/api/v1/ordering/problem-reports/', body: report, session });
      return { message: response.message };
    },
  };
}
