import { z } from 'zod';
import { isDateInPast } from '@/lib/date';

// Centralized schema rejecting past calendar dates
export const futureOrTodayDateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
  .refine(
    (val) => !val || !isDateInPast(val),
    { message: 'Date cannot be in the past. Please select today or a future date.' }
  );

// Supported 11 currencies
export const currencySchema = z
  .enum(['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'INR', 'SGD', 'AED', 'JPY', 'CHF'])
  .default('USD');

// 1. Authentication Schemas
export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long'),
  email: z.string().trim().email('Invalid email address').max(255),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  currency: currencySchema.optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address').max(255),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(255),
});

export const updatePasswordSchema = z.object({
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  confirmPassword: z.string().min(6, 'Confirm password must be at least 6 characters'),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

// 2. Project Creation Schema
export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(150, 'Project name cannot exceed 150 characters'),
  client_name: z.string().trim().min(1, 'Client name is required').max(150, 'Client name cannot exceed 150 characters'),
  client_email: z.string().trim().email('Invalid email address').max(255).optional().or(z.literal('')),
  description: z.string().trim().max(1000).optional().default(''),
  price: z.coerce.number().positive('Price must be greater than 0').max(1000000, 'Price exceeds maximum allowed limit'),
  currency: currencySchema,
  deadline: futureOrTodayDateStringSchema.optional().or(z.literal('')),
  revision_rounds: z.coerce.number().int().min(0).max(20).default(2),
  revision_requests_used: z.coerce.number().int().min(0).default(0),
  additional_rate: z.coerce.number().min(0).max(10000).default(75.0),
  priority: z.enum(['standard', 'high', 'urgent']).default('standard'),
  deliverables: z.array(z.string().trim().min(1).max(300)).min(1, 'At least one deliverable is required').max(50),
  included: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
  excluded: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
});

// 3. Project Update / Revision Schema
export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  project_name: z.string().trim().min(1).max(150).optional(),
  client_name: z.string().trim().min(1).max(150).optional(),
  client_email: z.string().trim().email().max(255).optional().or(z.literal('')),
  description: z.string().trim().max(1000).optional(),
  price: z.coerce.number().positive('Price must be greater than 0').max(1000000).optional(),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').optional().or(z.literal('')),
  revision_rounds: z.coerce.number().int().min(0).max(20).optional(),
  revision_requests_used: z.coerce.number().int().min(0).optional(),
  additional_rate: z.coerce.number().min(0).max(10000).optional(),
  priority: z.enum(['standard', 'high', 'urgent']).optional(),
  deliverables: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  included: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  excluded: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  resend: z.boolean().optional(),
});

// 4. Change Request Creation Schema (Freelancer initiated)
export const createChangeRequestSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(150, 'Title cannot exceed 150 characters').default('Change Request'),
  description: z.string().trim().min(3, 'Description must be at least 3 characters').max(1000, 'Description cannot exceed 1,000 characters'),
  additional_price: z.coerce.number().min(0, 'Additional price cannot be negative').max(500000),
  additional_days: z.coerce.number().int().min(0, 'Additional days cannot be negative').max(365).default(0),
});

// 5. Public Scope Approval Schema
export const approvePublicScopeSchema = z.object({
  client_name: z.string().trim().min(1, 'Your name is required to approve').max(150),
  client_email: z.string().trim().min(1, 'Your email is required to approve').email('Please enter a valid email address').max(255),
  client_phone: z.string().trim().max(30, 'Phone number cannot exceed 30 characters').optional().or(z.literal('')).nullable(),
});

// 6. Public Scope Decline Schema
export const declinePublicScopeSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a reason for declining (at least 3 characters)').max(1000, 'Reason cannot exceed 1,000 characters'),
  client_name: z.string().trim().max(150).optional().or(z.literal('')),
  client_email: z.string().trim().email('Invalid email address').max(255).optional().or(z.literal('')),
});

// 7. Public Change Request Response Schema
export const respondChangeRequestSchema = z.object({
  action: z.enum(['approve', 'request_revision', 'decline']),
  client_name: z.string().trim().max(150).optional().default('Client'),
  client_email: z.string().trim().email().max(255).optional().or(z.literal('')),
  message: z.string().trim().max(1000, 'Message cannot exceed 1,000 characters').optional().default(''),
});

// 8. Client Create Change Request Schema
export const clientCreateChangeRequestSchema = z.object({
  description: z.string().trim().min(3, 'Description must be at least 3 characters').max(1000, 'Description cannot exceed 1,000 characters'),
  additional_details: z.string().trim().max(1000, 'Additional details cannot exceed 1,000 characters').optional().default(''),
});

// 9. Freelancer Quote / Revise Proposal Schema
export const freelanceQuoteChangeRequestSchema = z.object({
  additional_price: z.coerce.number().min(0, 'Additional price cannot be negative').max(500000),
  additional_days: z.coerce.number().int().min(0, 'Additional days cannot be negative').max(365).default(0),
  message: z.string().trim().max(1000, 'Message cannot exceed 1,000 characters').optional().default(''),
});

// 10. Freelancer Decline Change Request Schema
export const freelanceDeclineChangeRequestSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a reason for declining (at least 3 characters)').max(1000, 'Reason cannot exceed 1,000 characters'),
});

// 11. Token Parameter Schema (Protects against SQL / traversal injection)
export const tokenParamSchema = z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/, 'Invalid token format');

// 12. Expense Category Enum & Schema
export const EXPENSE_CATEGORIES = [
  'Software',
  'Hosting',
  'Domain',
  'Equipment',
  'Outsourcing',
  'Marketing',
  'Other',
] as const;

export const expenseCategorySchema = z.string({ message: 'Category is required' }).trim().min(1, 'Category is required').max(50, 'Category cannot exceed 50 characters');

export const createExpenseSchema = z.object({
  description: z
    .string({ message: 'Description is required' })
    .trim()
    .min(1, 'Description is required')
    .max(100, 'Description cannot exceed 100 characters'),
  category: z
    .string({ message: 'Category is required' })
    .trim()
    .min(1, 'Category is required')
    .max(50, 'Category cannot exceed 50 characters'),
  amount: z.coerce
    .number({ message: 'Please enter a valid expense amount greater than 0' })
    .positive('Amount must be greater than 0')
    .max(1000000, 'Amount exceeds limit'),
  date: z
    .string({ message: 'Date is required and must be in YYYY-MM-DD format' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .default(() => new Date().toISOString().split('T')[0]),
  project_id: z
    .union([z.string().uuid('Invalid project ID'), z.literal(''), z.null()])
    .optional()
    .transform((val) => (val === '' || val === undefined ? null : val)),
  notes: z
    .string({ message: 'Notes must be a string' })
    .trim()
    .max(500, 'Notes cannot exceed 500 characters')
    .nullish()
    .transform((val) => (val == null ? '' : val.trim())),
});

// 13. Project Payment Schema
export const PAYMENT_STATUSES = ['received', 'pending', 'partial', 'overdue'] as const;
export const paymentStatusSchema = z.enum(PAYMENT_STATUSES);

export const createPaymentSchema = z.object({
  project_id: z.string().uuid('Please select a valid project'),
  amount: z.coerce.number().positive('Amount must be greater than 0').max(1000000, 'Amount exceeds limit'),
  received_amount: z.coerce.number().min(0, 'Received amount cannot be negative').max(1000000).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').default(() => new Date().toISOString().split('T')[0]),
  description: z.string().trim().min(1, 'Description is required').max(100, 'Description cannot exceed 100 characters').default('Project Payment'),
  status: paymentStatusSchema.default('received'),
  notes: z
    .string({ message: 'Notes must be a string' })
    .trim()
    .max(500, 'Notes cannot exceed 500 characters')
    .nullish()
    .transform((val) => (val == null ? '' : val.trim())),
});

export const updatePaymentSchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than 0').max(1000000).optional(),
  received_amount: z.coerce.number().min(0).max(1000000).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  description: z.string().trim().min(1).max(100, 'Description cannot exceed 100 characters').optional(),
  status: paymentStatusSchema.optional(),
  notes: z
    .string({ message: 'Notes must be a string' })
    .trim()
    .max(500, 'Notes cannot exceed 500 characters')
    .nullish()
    .transform((val) => (val == null ? '' : val.trim())),
});

// 14. Project Request Schemas
export const createProjectRequestSchema = z.object({
  freelancer_id: z.string().min(1, 'Freelancer ID is required'),
  client_name: z.string().trim().min(1, 'Your name is required').max(150, 'Name cannot exceed 150 characters'),
  client_email: z.string().trim().email('Valid email is required').max(255),
  client_phone: z.string().trim().max(30, 'WhatsApp number cannot exceed 30 characters').optional().or(z.literal('')).nullable(),
  whatsapp_number: z.string().trim().max(30, 'WhatsApp number cannot exceed 30 characters').optional().or(z.literal('')).nullable(),
  title: z.string().trim().min(1, 'Project title is required').max(100, 'Project title cannot exceed 100 characters'),
  description: z.string().trim().min(1, 'Project brief is required').max(2000, 'Project brief cannot exceed 2,000 characters'),
  deliverables: z.string().trim().max(1000, 'Deliverables cannot exceed 1,000 characters').optional().default(''),
  target_deadline: futureOrTodayDateStringSchema.optional().or(z.literal('')).nullable(),
  estimated_budget: z.coerce.number().min(0, 'Budget cannot be negative').max(10000000, 'Budget exceeds limit').optional().nullable(),
  currency: currencySchema.default('USD'),
  additional_requirements: z.string().trim().max(1500, 'Additional requirements cannot exceed 1,500 characters').optional().default(''),
});

export const clarificationRequestSchema = z.object({
  message: z.string().trim().min(1, 'Clarification message is required').max(1000, 'Message cannot exceed 1,000 characters'),
});

export const clarificationResponseSchema = z.object({
  response: z.string().trim().min(1, 'Response is required').max(2000, 'Response cannot exceed 2,000 characters'),
});

export const declineProjectRequestSchema = z.object({
  reason: z.string().trim().max(1000, 'Reason cannot exceed 1,000 characters').optional().default(''),
});

// 15. Support Request Schemas
export const supportIssueTypeSchema = z.enum([
  'general_question',
  'technical_problem',
  'project_issue',
  'billing_payments',
  'account_issue',
  'report_bug',
  'other',
]);

export const supportPrioritySchema = z.enum(['normal', 'high', 'urgent']).default('normal');

export const createSupportRequestSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name cannot exceed 100 characters'),
  email: z.string().trim().email('Valid email is required').max(255),
  issue_type: supportIssueTypeSchema,
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(200, 'Subject cannot exceed 200 characters'),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(5000, 'Message cannot exceed 5,000 characters'),
  project_id: z.string().uuid('Invalid project ID').optional().or(z.literal('')).nullable(),
  priority: supportPrioritySchema.optional().default('normal'),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateChangeRequestInput = z.infer<typeof createChangeRequestSchema>;
export type ApprovePublicScopeInput = z.infer<typeof approvePublicScopeSchema>;
export type DeclinePublicScopeInput = z.infer<typeof declinePublicScopeSchema>;
export type RespondChangeRequestInput = z.infer<typeof respondChangeRequestSchema>;
export type ClientCreateChangeRequestInput = z.infer<typeof clientCreateChangeRequestSchema>;
export type FreelanceQuoteChangeRequestInput = z.infer<typeof freelanceQuoteChangeRequestSchema>;
export type FreelanceDeclineChangeRequestInput = z.infer<typeof freelanceDeclineChangeRequestSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type UpdatePaymentInput = z.infer<typeof updatePaymentSchema>;
export type CreateProjectRequestInput = z.infer<typeof createProjectRequestSchema>;
export type ClarificationRequestInput = z.infer<typeof clarificationRequestSchema>;
export type ClarificationResponseInput = z.infer<typeof clarificationResponseSchema>;
export type DeclineProjectRequestInput = z.infer<typeof declineProjectRequestSchema>;
export type CreateSupportRequestInput = z.infer<typeof createSupportRequestSchema>;

