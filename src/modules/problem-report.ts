import type { Transport } from '../transport';
import type { ProblemCategory } from '../types';

export function problemReportModule(transport: Transport, session?: string) {
  return {
    /** Relato de problema da loja; `message` de 10 a 2000 caracteres. */
    async create(report: { category: ProblemCategory; message: string; screen?: string }): Promise<{ message: string }> {
      const response = await transport.request<{ success: true; message: string }>({ method: 'POST', path: '/api/v1/ordering/problem-reports/', body: report, session });
      return { message: response.message };
    },
  };
}
