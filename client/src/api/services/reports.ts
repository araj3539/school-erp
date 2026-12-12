import { ApiResponse, buildQueryParams } from "../types.js";
import { api } from "../client.js";

export interface ReportExportParams {
  reportType: "students" | "fees" | "attendance" | "results" | "fee-defaulters" | "fee-ledger" | "reconciliation-exceptions";
  format: "excel";
  filters?: Record<string, string | number | boolean>;
}

export interface ReportExportResult {
  url: string;
  filename: string;
}

export const reportsService = {
  async export(params: ReportExportParams): Promise<ApiResponse<ReportExportResult>> {
    const query = buildQueryParams({
      type: params.reportType,
      ...(params.filters as Record<string, string | number | boolean | undefined>),
    });
    const response = await api.get(`/reports/export?${query}`, { responseType: "blob" });
    const filename = `${params.reportType}-report.xlsx`;
    return {
      data: {
        url: URL.createObjectURL(response.data),
        filename,
      },
    };
  },
};
