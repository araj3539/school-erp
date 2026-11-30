import type { CreateExam, UpdateExam, MarksEntry as StudentMarks } from "@school-erp/shared";
import { PaginatedResponse, ListParams, buildQueryParams } from "../types.js";
import { api } from "../client.js";

export type CreateExamInput = CreateExam;
export type UpdateExamInput = UpdateExam;
export type MarksEntry = StudentMarks;
type Reference = string | { _id: string; name?: string; displayName?: string };

export interface Exam extends Omit<CreateExam, "classId" | "academicYearId" | "subjects"> {
  _id: string;
  classId: Reference;
  academicYearId: Reference;
  subjects: { subjectId: Reference; maxMarks: number; passMarks: number }[];
  status: "draft" | "published";
}
export interface PublishExamInput { examId: string; templateId?: string }
export interface BulkPublishInput { examIds: string[]; templateId?: string }
export interface BulkPublishResult {
  published: number;
  total: number;
  results: { examId: string; status: "published" | "skipped" | "error"; error?: string }[];
}
export interface ExamResult {
  _id: string;
  studentId: Reference;
  examId: Reference;
  marks: { subjectId: Reference; value: number; absent: boolean }[];
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  grade: string;
  result: "pass" | "fail";
  status: "draft" | "published";
}
export interface ExamQueryParams extends ListParams {
  classId?: string;
  academicYearId?: string;
  status?: "draft" | "published";
}
export const examsService = {
  async list(params?: ExamQueryParams) {
    const queryString = buildQueryParams(params as Record<string, string | number | boolean | undefined> ?? {});
    const response = await api.get<PaginatedResponse<Exam>>(`/exams?${queryString}`);
    return response.data;
  },

  async get(id: string) {
    const response = await api.get<{ exam: Exam }>(`/exams/${id}`);
    return response.data;
  },

  async create(input: CreateExamInput) {
    const response = await api.post<{ exam: Exam }>("/exams", input);
    return response.data;
  },

  async update(id: string, input: UpdateExamInput) {
    const response = await api.patch<{ exam: Exam }>(`/exams/${id}`, input);
    return response.data;
  },

  async publish(input: PublishExamInput) {
    const response = await api.post<{ exam: Exam }>(`/exams/${input.examId}/publish`, { templateId: input.templateId });
    return response.data;
  },

  async bulkPublish(input: BulkPublishInput) {
    const response = await api.post<BulkPublishResult>("/exams/bulk-publish", input);
    return response.data;
  },

  async upsertMarks(examId: string, entry: MarksEntry) {
    return (await api.put<{ result: ExamResult }>(`/exams/${examId}/results`, entry)).data;
  },

  async getResults(examId: string, page = 1) {
    return (await api.get<PaginatedResponse<ExamResult>>(`/exams/results/list?examId=${examId}&page=${page}`)).data;
  },

  async downloadReportCard(resultId: string) {
    return (await api.get(`/exams/results/${resultId}/report-card`, { responseType: "blob" })).data;
  },
};
