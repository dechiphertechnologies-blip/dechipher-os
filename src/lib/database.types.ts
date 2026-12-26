
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "announcements": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"priority": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"priority"?: string,"title": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"priority"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcements_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"approval_requests": {
                  Row: {
                    "amount": number | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_comment": string | null,"description": string | null,"entity_id": string | null,"entity_table": string | null,"id": string,"link": string | null,"requested_by": string | null,"required_permission": string,"status": Database["public"]['Enums']["approval_status"],"title": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_comment"?: string | null,"description"?: string | null,"entity_id"?: string | null,"entity_table"?: string | null,"id"?: string,"link"?: string | null,"requested_by"?: string | null,"required_permission": string,"status"?: Database["public"]['Enums']["approval_status"],"title": string,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_comment"?: string | null,"description"?: string | null,"entity_id"?: string | null,"entity_table"?: string | null,"id"?: string,"link"?: string | null,"requested_by"?: string | null,"required_permission"?: string,"status"?: Database["public"]['Enums']["approval_status"],"title"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "approval_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approval_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approval_requests_required_permission_fkey"
      columns: ["required_permission"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["key"]
    }
                  ]
                },"archive_files": {
                  Row: {
                    "created_at": string,"file_name": string | null,"folder_id": string,"id": string,"mime_type": string | null,"size_bytes": number | null,"storage_path": string | null,"title": string,"uploaded_by": string | null,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name"?: string | null,"folder_id": string,"id"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"title": string,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string | null,"folder_id"?: string,"id"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"title"?: string,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "archive_files_folder_id_fkey"
      columns: ["folder_id"]
isOneToOne: false
      referencedRelation: "archive_folders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "archive_files_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"archive_folders": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string,"parent_id": string | null,"project_id": string | null,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"parent_id"?: string | null,"project_id"?: string | null,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"parent_id"?: string | null,"project_id"?: string | null,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "archive_folders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "archive_folders_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "archive_folders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "archive_folders_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "archive_folders_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "archive_folders_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_user": string | null,"changes": Json | null,"created_at": string,"id": number,"record_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_user"?: string | null,"changes"?: Json | null,"created_at"?: string,"id"?: never,"record_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_user"?: string | null,"changes"?: Json | null,"created_at"?: string,"id"?: never,"record_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"bd_activities": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"id": string,"kind": string,"lead_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"lead_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"lead_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bd_activities_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bd_activities_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "bd_leads"
      referencedColumns: ["id"]
    }
                  ]
                },"bd_leads": {
                  Row: {
                    "brief_id": string | null,"client_id": string | null,"closed_at": string | null,"code": string,"contact_email": string | null,"contact_name": string | null,"contact_phone": string | null,"created_at": string,"created_by": string | null,"engagement_type": Database["public"]['Enums']["engagement_type"],"estimated_value": number | null,"id": string,"industry": string | null,"lost_reason": string | null,"next_action": string | null,"next_action_on": string | null,"notes": string | null,"organisation": string,"owner_id": string | null,"project_id": string | null,"source": string,"stage": Database["public"]['Enums']["lead_stage"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brief_id"?: string | null,"client_id"?: string | null,"closed_at"?: string | null,"code"?: string,"contact_email"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"engagement_type"?: Database["public"]['Enums']["engagement_type"],"estimated_value"?: number | null,"id"?: string,"industry"?: string | null,"lost_reason"?: string | null,"next_action"?: string | null,"next_action_on"?: string | null,"notes"?: string | null,"organisation": string,"owner_id"?: string | null,"project_id"?: string | null,"source"?: string,"stage"?: Database["public"]['Enums']["lead_stage"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "brief_id"?: string | null,"client_id"?: string | null,"closed_at"?: string | null,"code"?: string,"contact_email"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"engagement_type"?: Database["public"]['Enums']["engagement_type"],"estimated_value"?: number | null,"id"?: string,"industry"?: string | null,"lost_reason"?: string | null,"next_action"?: string | null,"next_action_on"?: string | null,"notes"?: string | null,"organisation"?: string,"owner_id"?: string | null,"project_id"?: string | null,"source"?: string,"stage"?: Database["public"]['Enums']["lead_stage"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bd_leads_brief_id_fkey"
      columns: ["brief_id"]
isOneToOne: false
      referencedRelation: "project_briefs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bd_leads_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bd_leads_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bd_leads_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bd_leads_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "bd_leads_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bd_leads_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"calls": {
                  Row: {
                    "conversation_id": string,"ended_at": string | null,"ended_by": string | null,"id": string,"kind": string,"room": string,"started_at": string,"started_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"ended_at"?: string | null,"ended_by"?: string | null,"id"?: string,"kind": string,"room": string,"started_at"?: string,"started_by"?: string | null
                  }
                  Update: {
                    "conversation_id"?: string,"ended_at"?: string | null,"ended_by"?: string | null,"id"?: string,"kind"?: string,"room"?: string,"started_at"?: string,"started_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "calls_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calls_ended_by_fkey"
      columns: ["ended_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calls_started_by_fkey"
      columns: ["started_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"client_invitations": {
                  Row: {
                    "accepted_at": string | null,"client_id": string,"created_at": string,"email": string,"expires_at": string,"full_name": string,"id": string,"invited_by": string | null,"project_id": string | null,"status": Database["public"]['Enums']["invitation_status"],"title": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"client_id": string,"created_at"?: string,"email": string,"expires_at"?: string,"full_name": string,"id"?: string,"invited_by"?: string | null,"project_id"?: string | null,"status"?: Database["public"]['Enums']["invitation_status"],"title"?: string | null,"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"client_id"?: string,"created_at"?: string,"email"?: string,"expires_at"?: string,"full_name"?: string,"id"?: string,"invited_by"?: string | null,"project_id"?: string | null,"status"?: Database["public"]['Enums']["invitation_status"],"title"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_invitations_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_invitations_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "client_invitations_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_invitations_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"client_users": {
                  Row: {
                    "client_id": string,"created_at": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"title": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"email": string,"full_name": string,"id"?: string,"is_active"?: boolean,"title"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"title"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_users_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "address": string | null,"contact_name": string | null,"created_at": string,"email": string | null,"id": string,"industry": string | null,"is_demo": boolean,"name": string,"organisation_type": string | null,"phone": string | null,"principal_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"contact_name"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"industry"?: string | null,"is_demo"?: boolean,"name": string,"organisation_type"?: string | null,"phone"?: string | null,"principal_name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"contact_name"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"industry"?: string | null,"is_demo"?: boolean,"name"?: string,"organisation_type"?: string | null,"phone"?: string | null,"principal_name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"companies": {
                  Row: {
                    "accent_color": string,"address": string | null,"annual_leave_days": number,"body_font": string | null,"brand_color": string,"created_at": string,"email": string | null,"heading_font": string | null,"id": string,"is_active": boolean,"is_home": boolean,"legal_name": string | null,"logo_dark_url": string | null,"logo_url": string | null,"logo_wide_url": string | null,"name": string,"phone": string | null,"short_code": string,"tagline": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accent_color"?: string,"address"?: string | null,"annual_leave_days"?: number,"body_font"?: string | null,"brand_color"?: string,"created_at"?: string,"email"?: string | null,"heading_font"?: string | null,"id"?: string,"is_active"?: boolean,"is_home"?: boolean,"legal_name"?: string | null,"logo_dark_url"?: string | null,"logo_url"?: string | null,"logo_wide_url"?: string | null,"name": string,"phone"?: string | null,"short_code": string,"tagline"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "accent_color"?: string,"address"?: string | null,"annual_leave_days"?: number,"body_font"?: string | null,"brand_color"?: string,"created_at"?: string,"email"?: string | null,"heading_font"?: string | null,"id"?: string,"is_active"?: boolean,"is_home"?: boolean,"legal_name"?: string | null,"logo_dark_url"?: string | null,"logo_url"?: string | null,"logo_wide_url"?: string | null,"name"?: string,"phone"?: string | null,"short_code"?: string,"tagline"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"company_documents": {
                  Row: {
                    "audience": string,"created_at": string,"department_id": string | null,"description": string | null,"file_name": string | null,"folder": string,"id": string,"mime_type": string | null,"size_bytes": number | null,"storage_path": string | null,"title": string,"updated_at": string,"uploaded_by": string | null,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"file_name"?: string | null,"folder"?: string,"id"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"title": string,"updated_at"?: string,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Update: {
                    "audience"?: string,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"file_name"?: string | null,"folder"?: string,"id"?: string,"mime_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"title"?: string,"updated_at"?: string,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_documents_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_documents_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_documents_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"company_settings": {
                  Row: {
                    "annual_leave_days": number,"company_name": string,"currency": string,"fiscal_year_start_month": number,"id": boolean,"ops_ceo_limit": number,"ops_finance_limit": number,"tagline": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "annual_leave_days"?: number,"company_name"?: string,"currency"?: string,"fiscal_year_start_month"?: number,"id"?: boolean,"ops_ceo_limit"?: number,"ops_finance_limit"?: number,"tagline"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "annual_leave_days"?: number,"company_name"?: string,"currency"?: string,"fiscal_year_start_month"?: number,"id"?: boolean,"ops_ceo_limit"?: number,"ops_finance_limit"?: number,"tagline"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"company_signatories": {
                  Row: {
                    "company_id": string,"employee_id": string,"signature_path": string | null,"slot": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"employee_id": string,"signature_path"?: string | null,"slot": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"employee_id"?: string,"signature_path"?: string | null,"slot"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_signatories_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "company_signatories_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"contract_engagements": {
                  Row: {
                    "ceo_id": string | null,"ceo_name": string,"ceo_signature_path": string,"ceo_title": string,"code": string,"company_id": string,"created_at": string,"created_by": string | null,"duties": string | null,"employee_id": string,"end_note": string | null,"ended_at": string | null,"ends_on": string | null,"faculty": string | null,"id": string,"institution": string | null,"kind": string,"letter": string,"level": string | null,"licence_expiry": string | null,"licence_no": string | null,"matric_no": string | null,"partner_id": string | null,"partner_name": string | null,"partner_signature_path": string | null,"partner_title": string | null,"pay_amount": number | null,"pay_basis": string,"position_title": string | null,"starts_on": string,"status": string,"updated_at": string,"vehicle_plate": string | null,"vehicle_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ceo_id"?: string | null,"ceo_name": string,"ceo_signature_path": string,"ceo_title": string,"code"?: string,"company_id": string,"created_at"?: string,"created_by"?: string | null,"duties"?: string | null,"employee_id": string,"end_note"?: string | null,"ended_at"?: string | null,"ends_on"?: string | null,"faculty"?: string | null,"id"?: string,"institution"?: string | null,"kind": string,"letter": string,"level"?: string | null,"licence_expiry"?: string | null,"licence_no"?: string | null,"matric_no"?: string | null,"partner_id"?: string | null,"partner_name"?: string | null,"partner_signature_path"?: string | null,"partner_title"?: string | null,"pay_amount"?: number | null,"pay_basis": string,"position_title"?: string | null,"starts_on": string,"status"?: string,"updated_at"?: string,"vehicle_plate"?: string | null,"vehicle_type"?: string | null
                  }
                  Update: {
                    "ceo_id"?: string | null,"ceo_name"?: string,"ceo_signature_path"?: string,"ceo_title"?: string,"code"?: string,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"duties"?: string | null,"employee_id"?: string,"end_note"?: string | null,"ended_at"?: string | null,"ends_on"?: string | null,"faculty"?: string | null,"id"?: string,"institution"?: string | null,"kind"?: string,"letter"?: string,"level"?: string | null,"licence_expiry"?: string | null,"licence_no"?: string | null,"matric_no"?: string | null,"partner_id"?: string | null,"partner_name"?: string | null,"partner_signature_path"?: string | null,"partner_title"?: string | null,"pay_amount"?: number | null,"pay_basis"?: string,"position_title"?: string | null,"starts_on"?: string,"status"?: string,"updated_at"?: string,"vehicle_plate"?: string | null,"vehicle_type"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contract_engagements_ceo_id_fkey"
      columns: ["ceo_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contract_engagements_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contract_engagements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contract_engagements_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contract_engagements_partner_id_fkey"
      columns: ["partner_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"conversation_members": {
                  Row: {
                    "conversation_id": string,"employee_id": string,"joined_at": string,"last_read_at": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"employee_id": string,"joined_at"?: string,"last_read_at"?: string,"role"?: string
                  }
                  Update: {
                    "conversation_id"?: string,"employee_id"?: string,"joined_at"?: string,"last_read_at"?: string,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversation_members_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversation_members_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "company_id": string | null,"counterpart_department_id": string | null,"counterpart_employee_id": string | null,"created_at": string,"created_by": string | null,"department_id": string | null,"direct_key": string | null,"id": string,"kind": Database["public"]['Enums']["conversation_kind"],"last_message_at": string | null,"name": string | null,"project_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id"?: string | null,"counterpart_department_id"?: string | null,"counterpart_employee_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"direct_key"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["conversation_kind"],"last_message_at"?: string | null,"name"?: string | null,"project_id"?: string | null
                  }
                  Update: {
                    "company_id"?: string | null,"counterpart_department_id"?: string | null,"counterpart_employee_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"direct_key"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["conversation_kind"],"last_message_at"?: string | null,"name"?: string | null,"project_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_counterpart_department_id_fkey"
      columns: ["counterpart_department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_counterpart_department_id_fkey"
      columns: ["counterpart_department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_counterpart_employee_id_fkey"
      columns: ["counterpart_employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "conversations_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "code": string,"company_id": string,"created_at": string,"description": string | null,"head_id": string | null,"id": string,"is_active": boolean,"name": string,"parent_id": string | null,"project_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"company_id"?: string,"created_at"?: string,"description"?: string | null,"head_id"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"parent_id"?: string | null,"project_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"company_id"?: string,"created_at"?: string,"description"?: string | null,"head_id"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"parent_id"?: string | null,"project_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_head_fk"
      columns: ["head_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "departments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_compensation": {
                  Row: {
                    "annual_rent": number,"bank_account_name": string | null,"bank_account_ref": string | null,"bank_name": string | null,"base_salary": number,"currency": string,"effective_from": string,"employee_id": string,"housing_allowance": number,"monthly_allowances": number,"pay_frequency": string,"pension_pfa": string | null,"pension_rsa_pin": string | null,"salary_confirmed_at": string | null,"tax_id": string | null,"transport_allowance": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "annual_rent"?: number,"bank_account_name"?: string | null,"bank_account_ref"?: string | null,"bank_name"?: string | null,"base_salary"?: number,"currency"?: string,"effective_from"?: string,"employee_id": string,"housing_allowance"?: number,"monthly_allowances"?: number,"pay_frequency"?: string,"pension_pfa"?: string | null,"pension_rsa_pin"?: string | null,"salary_confirmed_at"?: string | null,"tax_id"?: string | null,"transport_allowance"?: number,"updated_at"?: string
                  }
                  Update: {
                    "annual_rent"?: number,"bank_account_name"?: string | null,"bank_account_ref"?: string | null,"bank_name"?: string | null,"base_salary"?: number,"currency"?: string,"effective_from"?: string,"employee_id"?: string,"housing_allowance"?: number,"monthly_allowances"?: number,"pay_frequency"?: string,"pension_pfa"?: string | null,"pension_rsa_pin"?: string | null,"salary_confirmed_at"?: string | null,"tax_id"?: string | null,"transport_allowance"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_compensation_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: true
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_invitations": {
                  Row: {
                    "accepted_at": string | null,"base_salary": number | null,"company_id": string,"created_at": string,"department_id": string | null,"email": string,"employee_id": string | null,"employment_type": Database["public"]['Enums']["employment_type"],"expires_at": string,"first_name": string,"hire_date": string,"id": string,"invited_by": string | null,"job_title": string,"last_name": string,"manager_id": string | null,"monthly_allowances": number,"personal_message": string | null,"position_id": string | null,"role_id": string,"status": Database["public"]['Enums']["invitation_status"],"token_hash": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"base_salary"?: number | null,"company_id"?: string,"created_at"?: string,"department_id"?: string | null,"email": string,"employee_id"?: string | null,"employment_type"?: Database["public"]['Enums']["employment_type"],"expires_at"?: string,"first_name": string,"hire_date"?: string,"id"?: string,"invited_by"?: string | null,"job_title": string,"last_name": string,"manager_id"?: string | null,"monthly_allowances"?: number,"personal_message"?: string | null,"position_id"?: string | null,"role_id": string,"status"?: Database["public"]['Enums']["invitation_status"],"token_hash": string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"base_salary"?: number | null,"company_id"?: string,"created_at"?: string,"department_id"?: string | null,"email"?: string,"employee_id"?: string | null,"employment_type"?: Database["public"]['Enums']["employment_type"],"expires_at"?: string,"first_name"?: string,"hire_date"?: string,"id"?: string,"invited_by"?: string | null,"job_title"?: string,"last_name"?: string,"manager_id"?: string | null,"monthly_allowances"?: number,"personal_message"?: string | null,"position_id"?: string | null,"role_id"?: string,"status"?: Database["public"]['Enums']["invitation_status"],"token_hash"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_invitations_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_invitations_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_invitations_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_invitations_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_invitations_manager_id_fkey"
      columns: ["manager_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_invitations_position_id_fkey"
      columns: ["position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_invitations_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_personal": {
                  Row: {
                    "cv_path": string | null,"date_of_birth": string | null,"emergency_contact_name": string | null,"emergency_contact_phone": string | null,"emergency_contact_relationship": string | null,"employee_id": string,"gender": string | null,"guarantor_address": string | null,"guarantor_name": string | null,"guarantor_occupation": string | null,"guarantor_phone": string | null,"highest_qualification": string | null,"id_document_path": string | null,"id_document_type": string | null,"institution": string | null,"kyc_note": string | null,"kyc_photo_path": string | null,"kyc_reviewed_at": string | null,"kyc_reviewed_by": string | null,"kyc_status": Database["public"]['Enums']["kyc_status"],"kyc_submitted_at": string | null,"lga": string | null,"marital_status": string | null,"next_of_kin_address": string | null,"next_of_kin_name": string | null,"next_of_kin_phone": string | null,"next_of_kin_relationship": string | null,"nin": string | null,"qualification_year": number | null,"residential_address": string | null,"state_of_origin": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cv_path"?: string | null,"date_of_birth"?: string | null,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"emergency_contact_relationship"?: string | null,"employee_id": string,"gender"?: string | null,"guarantor_address"?: string | null,"guarantor_name"?: string | null,"guarantor_occupation"?: string | null,"guarantor_phone"?: string | null,"highest_qualification"?: string | null,"id_document_path"?: string | null,"id_document_type"?: string | null,"institution"?: string | null,"kyc_note"?: string | null,"kyc_photo_path"?: string | null,"kyc_reviewed_at"?: string | null,"kyc_reviewed_by"?: string | null,"kyc_status"?: Database["public"]['Enums']["kyc_status"],"kyc_submitted_at"?: string | null,"lga"?: string | null,"marital_status"?: string | null,"next_of_kin_address"?: string | null,"next_of_kin_name"?: string | null,"next_of_kin_phone"?: string | null,"next_of_kin_relationship"?: string | null,"nin"?: string | null,"qualification_year"?: number | null,"residential_address"?: string | null,"state_of_origin"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "cv_path"?: string | null,"date_of_birth"?: string | null,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"emergency_contact_relationship"?: string | null,"employee_id"?: string,"gender"?: string | null,"guarantor_address"?: string | null,"guarantor_name"?: string | null,"guarantor_occupation"?: string | null,"guarantor_phone"?: string | null,"highest_qualification"?: string | null,"id_document_path"?: string | null,"id_document_type"?: string | null,"institution"?: string | null,"kyc_note"?: string | null,"kyc_photo_path"?: string | null,"kyc_reviewed_at"?: string | null,"kyc_reviewed_by"?: string | null,"kyc_status"?: Database["public"]['Enums']["kyc_status"],"kyc_submitted_at"?: string | null,"lga"?: string | null,"marital_status"?: string | null,"next_of_kin_address"?: string | null,"next_of_kin_name"?: string | null,"next_of_kin_phone"?: string | null,"next_of_kin_relationship"?: string | null,"nin"?: string | null,"qualification_year"?: number | null,"residential_address"?: string | null,"state_of_origin"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_personal_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: true
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_personal_kyc_reviewed_by_fkey"
      columns: ["kyc_reviewed_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"employees": {
                  Row: {
                    "avatar_url": string | null,"bio": string | null,"company_id": string,"created_at": string,"department_id": string | null,"email": string | null,"employee_no": string,"employment_status": Database["public"]['Enums']["employment_status"],"employment_type": Database["public"]['Enums']["employment_type"],"exit_date": string | null,"first_name": string,"hire_date": string,"id": string,"is_demo": boolean,"job_title": string,"last_name": string,"last_seen_at": string | null,"manager_id": string | null,"phone": string | null,"role_id": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"bio"?: string | null,"company_id"?: string,"created_at"?: string,"department_id"?: string | null,"email"?: string | null,"employee_no"?: string,"employment_status"?: Database["public"]['Enums']["employment_status"],"employment_type"?: Database["public"]['Enums']["employment_type"],"exit_date"?: string | null,"first_name": string,"hire_date"?: string,"id"?: string,"is_demo"?: boolean,"job_title"?: string,"last_name": string,"last_seen_at"?: string | null,"manager_id"?: string | null,"phone"?: string | null,"role_id": string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "avatar_url"?: string | null,"bio"?: string | null,"company_id"?: string,"created_at"?: string,"department_id"?: string | null,"email"?: string | null,"employee_no"?: string,"employment_status"?: Database["public"]['Enums']["employment_status"],"employment_type"?: Database["public"]['Enums']["employment_type"],"exit_date"?: string | null,"first_name"?: string,"hire_date"?: string,"id"?: string,"is_demo"?: boolean,"job_title"?: string,"last_name"?: string,"last_seen_at"?: string | null,"manager_id"?: string | null,"phone"?: string | null,"role_id"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "employees_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employees_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employees_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employees_manager_id_fkey"
      columns: ["manager_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employees_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_claims": {
                  Row: {
                    "amount": number,"bank_account_name": string | null,"bank_account_no": string | null,"bank_name": string | null,"category": string,"code": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"description": string | null,"employee_id": string,"id": string,"paid_at": string | null,"paid_reference": string | null,"project_id": string | null,"receipt_name": string | null,"receipt_path": string | null,"spent_on": string,"status": string,"title": string,"transaction_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"bank_account_name"?: string | null,"bank_account_no"?: string | null,"bank_name"?: string | null,"category": string,"code"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"description"?: string | null,"employee_id"?: string,"id"?: string,"paid_at"?: string | null,"paid_reference"?: string | null,"project_id"?: string | null,"receipt_name"?: string | null,"receipt_path"?: string | null,"spent_on": string,"status"?: string,"title": string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"bank_account_name"?: string | null,"bank_account_no"?: string | null,"bank_name"?: string | null,"category"?: string,"code"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"description"?: string | null,"employee_id"?: string,"id"?: string,"paid_at"?: string | null,"paid_reference"?: string | null,"project_id"?: string | null,"receipt_name"?: string | null,"receipt_path"?: string | null,"spent_on"?: string,"status"?: string,"title"?: string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_claims_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_claims_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_claims_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "expense_claims_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_claims_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_claims_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "finance_transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"finance_transactions": {
                  Row: {
                    "amount": number,"category": string,"created_at": string,"currency": string,"description": string | null,"employee_id": string | null,"id": string,"is_demo": boolean,"locked": boolean,"project_id": string | null,"receipt_name": string | null,"receipt_path": string | null,"recorded_by": string | null,"reference": string | null,"txn_date": string,"type": Database["public"]['Enums']["txn_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"category": string,"created_at"?: string,"currency"?: string,"description"?: string | null,"employee_id"?: string | null,"id"?: string,"is_demo"?: boolean,"locked"?: boolean,"project_id"?: string | null,"receipt_name"?: string | null,"receipt_path"?: string | null,"recorded_by"?: string | null,"reference"?: string | null,"txn_date"?: string,"type": Database["public"]['Enums']["txn_type"],"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"category"?: string,"created_at"?: string,"currency"?: string,"description"?: string | null,"employee_id"?: string | null,"id"?: string,"is_demo"?: boolean,"locked"?: boolean,"project_id"?: string | null,"receipt_name"?: string | null,"receipt_path"?: string | null,"recorded_by"?: string | null,"reference"?: string | null,"txn_date"?: string,"type"?: Database["public"]['Enums']["txn_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "finance_transactions_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finance_transactions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "finance_transactions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finance_transactions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finance_transactions_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "amount": number,"amount_paid": number,"client_id": string | null,"created_at": string,"currency": string,"due_date": string,"id": string,"invoice_no": string,"is_demo": boolean,"issue_date": string,"project_id": string | null,"status": Database["public"]['Enums']["invoice_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"amount_paid"?: number,"client_id"?: string | null,"created_at"?: string,"currency"?: string,"due_date": string,"id"?: string,"invoice_no": string,"is_demo"?: boolean,"issue_date"?: string,"project_id"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"],"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"amount_paid"?: number,"client_id"?: string | null,"created_at"?: string,"currency"?: string,"due_date"?: string,"id"?: string,"invoice_no"?: string,"is_demo"?: boolean,"issue_date"?: string,"project_id"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "invoices_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_requests": {
                  Row: {
                    "created_at": string,"days": number,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"employee_id": string,"end_date": string,"handover_note": string | null,"id": string,"leave_type": Database["public"]['Enums']["leave_type"],"reason": string | null,"start_date": string,"status": Database["public"]['Enums']["leave_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"days": number,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"employee_id"?: string,"end_date": string,"handover_note"?: string | null,"id"?: string,"leave_type"?: Database["public"]['Enums']["leave_type"],"reason"?: string | null,"start_date": string,"status"?: Database["public"]['Enums']["leave_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"days"?: number,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"employee_id"?: string,"end_date"?: string,"handover_note"?: string | null,"id"?: string,"leave_type"?: Database["public"]['Enums']["leave_type"],"reason"?: string | null,"start_date"?: string,"status"?: Database["public"]['Enums']["leave_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_requests_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"meeting_attendees": {
                  Row: {
                    "employee_id": string,"meeting_id": string,"response": string
                  }
                  ComputedFields: never
                  Insert: {
                    "employee_id": string,"meeting_id": string,"response"?: string
                  }
                  Update: {
                    "employee_id"?: string,"meeting_id"?: string,"response"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meeting_attendees_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meeting_attendees_meeting_id_fkey"
      columns: ["meeting_id"]
isOneToOne: false
      referencedRelation: "meetings"
      referencedColumns: ["id"]
    }
                  ]
                },"meetings": {
                  Row: {
                    "agenda": string | null,"cancelled_at": string | null,"client_invited": boolean,"created_at": string,"ends_at": string,"id": string,"is_demo": boolean,"join_url": string | null,"location": string | null,"minutes": string | null,"organizer_id": string | null,"project_id": string | null,"starts_at": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agenda"?: string | null,"cancelled_at"?: string | null,"client_invited"?: boolean,"created_at"?: string,"ends_at": string,"id"?: string,"is_demo"?: boolean,"join_url"?: string | null,"location"?: string | null,"minutes"?: string | null,"organizer_id"?: string | null,"project_id"?: string | null,"starts_at": string,"title": string
                  }
                  Update: {
                    "agenda"?: string | null,"cancelled_at"?: string | null,"client_invited"?: boolean,"created_at"?: string,"ends_at"?: string,"id"?: string,"is_demo"?: boolean,"join_url"?: string | null,"location"?: string | null,"minutes"?: string | null,"organizer_id"?: string | null,"project_id"?: string | null,"starts_at"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meetings_organizer_id_fkey"
      columns: ["organizer_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meetings_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "meetings_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meetings_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "as_department_id": string | null,"attachment_kind": string | null,"attachment_name": string | null,"attachment_path": string | null,"attachment_size": number | null,"attachment_type": string | null,"body": string,"conversation_id": string,"created_at": string,"deleted_at": string | null,"duration_ms": number | null,"edited_at": string | null,"id": string,"reply_to_id": string | null,"sender_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "as_department_id"?: string | null,"attachment_kind"?: string | null,"attachment_name"?: string | null,"attachment_path"?: string | null,"attachment_size"?: number | null,"attachment_type"?: string | null,"body": string,"conversation_id": string,"created_at"?: string,"deleted_at"?: string | null,"duration_ms"?: number | null,"edited_at"?: string | null,"id"?: string,"reply_to_id"?: string | null,"sender_id"?: string | null
                  }
                  Update: {
                    "as_department_id"?: string | null,"attachment_kind"?: string | null,"attachment_name"?: string | null,"attachment_path"?: string | null,"attachment_size"?: number | null,"attachment_type"?: string | null,"body"?: string,"conversation_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"duration_ms"?: number | null,"edited_at"?: string | null,"id"?: string,"reply_to_id"?: string | null,"sender_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_as_department_id_fkey"
      columns: ["as_department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_as_department_id_fkey"
      columns: ["as_department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_reply_to_id_fkey"
      columns: ["reply_to_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"milestones": {
                  Row: {
                    "budget_amount": number,"client_visible": boolean,"completed_at": string | null,"created_at": string,"description": string | null,"due_date": string | null,"id": string,"position": number,"project_id": string,"result_summary": string | null,"status": Database["public"]['Enums']["milestone_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_amount"?: number,"client_visible"?: boolean,"completed_at"?: string | null,"created_at"?: string,"description"?: string | null,"due_date"?: string | null,"id"?: string,"position"?: number,"project_id": string,"result_summary"?: string | null,"status"?: Database["public"]['Enums']["milestone_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "budget_amount"?: number,"client_visible"?: boolean,"completed_at"?: string | null,"created_at"?: string,"description"?: string | null,"due_date"?: string | null,"id"?: string,"position"?: number,"project_id"?: string,"result_summary"?: string | null,"status"?: Database["public"]['Enums']["milestone_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "milestones_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "milestones_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "milestones_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"id": string,"is_read": boolean,"link": string | null,"recipient_id": string,"title": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"is_read"?: boolean,"link"?: string | null,"recipient_id": string,"title": string,"type": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"is_read"?: boolean,"link"?: string | null,"recipient_id"?: string,"title"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_asset_events": {
                  Row: {
                    "asset_id": string,"by_id": string | null,"condition": string | null,"created_at": string,"employee_id": string | null,"id": string,"kind": string,"note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"by_id"?: string | null,"condition"?: string | null,"created_at"?: string,"employee_id"?: string | null,"id"?: string,"kind": string,"note"?: string | null
                  }
                  Update: {
                    "asset_id"?: string,"by_id"?: string | null,"condition"?: string | null,"created_at"?: string,"employee_id"?: string | null,"id"?: string,"kind"?: string,"note"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_asset_events_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "ops_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_asset_events_by_id_fkey"
      columns: ["by_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_asset_events_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_assets": {
                  Row: {
                    "acknowledged_at": string | null,"assigned_at": string | null,"brand_model": string | null,"category": string,"code": string,"condition": string,"created_at": string,"holder_id": string | null,"id": string,"location": string | null,"name": string,"notes": string | null,"purchase_date": string | null,"purchase_value": number | null,"serial_no": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"assigned_at"?: string | null,"brand_model"?: string | null,"category": string,"code"?: string,"condition"?: string,"created_at"?: string,"holder_id"?: string | null,"id"?: string,"location"?: string | null,"name": string,"notes"?: string | null,"purchase_date"?: string | null,"purchase_value"?: number | null,"serial_no"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"assigned_at"?: string | null,"brand_model"?: string | null,"category"?: string,"code"?: string,"condition"?: string,"created_at"?: string,"holder_id"?: string | null,"id"?: string,"location"?: string | null,"name"?: string,"notes"?: string | null,"purchase_date"?: string | null,"purchase_value"?: number | null,"serial_no"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_assets_holder_id_fkey"
      columns: ["holder_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_checklist_runs": {
                  Row: {
                    "checklist_id": string,"completed_at": string | null,"completed_by": string | null,"id": string,"note": string | null,"period_start": string,"ticked": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checklist_id": string,"completed_at"?: string | null,"completed_by"?: string | null,"id"?: string,"note"?: string | null,"period_start": string,"ticked"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "checklist_id"?: string,"completed_at"?: string | null,"completed_by"?: string | null,"id"?: string,"note"?: string | null,"period_start"?: string,"ticked"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_checklist_runs_checklist_id_fkey"
      columns: ["checklist_id"]
isOneToOne: false
      referencedRelation: "ops_checklists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_checklist_runs_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_checklists": {
                  Row: {
                    "active": boolean,"assignee_id": string,"created_at": string,"created_by": string | null,"department_id": string | null,"frequency": string,"id": string,"items": NonNullable<Json>,"sop_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"assignee_id": string,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"frequency": string,"id"?: string,"items": NonNullable<Json>,"sop_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"assignee_id"?: string,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"frequency"?: string,"id"?: string,"items"?: NonNullable<Json>,"sop_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_checklists_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_checklists_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_checklists_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_checklists_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_checklists_sop_id_fkey"
      columns: ["sop_id"]
isOneToOne: false
      referencedRelation: "ops_sops"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_incident_actions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"done_at": string | null,"due_on": string | null,"id": string,"incident_id": string,"owner_id": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"due_on"?: string | null,"id"?: string,"incident_id": string,"owner_id"?: string | null,"title": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"due_on"?: string | null,"id"?: string,"incident_id"?: string,"owner_id"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_incident_actions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_incident_actions_incident_id_fkey"
      columns: ["incident_id"]
isOneToOne: false
      referencedRelation: "ops_incidents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_incident_actions_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_incidents": {
                  Row: {
                    "category": string,"closed_at": string | null,"code": string,"created_at": string,"department_id": string | null,"description": string,"id": string,"immediate_action": string | null,"location": string | null,"occurred_at": string,"owner_id": string | null,"project_id": string | null,"reported_by": string | null,"resolution": string | null,"resolved_at": string | null,"root_cause": string | null,"severity": string,"status": string,"title": string,"updated_at": string,"can_run_incident": boolean | null,"can_see_incident": boolean | null
                  }
                  ComputedFields: "can_run_incident" | "can_see_incident"
                  Insert: {
                    "category": string,"closed_at"?: string | null,"code"?: string,"created_at"?: string,"department_id"?: string | null,"description": string,"id"?: string,"immediate_action"?: string | null,"location"?: string | null,"occurred_at": string,"owner_id"?: string | null,"project_id"?: string | null,"reported_by"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"root_cause"?: string | null,"severity": string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string,"closed_at"?: string | null,"code"?: string,"created_at"?: string,"department_id"?: string | null,"description"?: string,"id"?: string,"immediate_action"?: string | null,"location"?: string | null,"occurred_at"?: string,"owner_id"?: string | null,"project_id"?: string | null,"reported_by"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"root_cause"?: string | null,"severity"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_incidents_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_incidents_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_incidents_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_incidents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "ops_incidents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_incidents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_incidents_reported_by_fkey"
      columns: ["reported_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_request_notes": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"request_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_request_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_request_notes_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "ops_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_requests": {
                  Row: {
                    "amount": number | null,"assignee_id": string | null,"category": string,"ceo_at": string | null,"ceo_by": string | null,"code": string,"completed_at": string | null,"created_at": string,"decision_note": string | null,"department_id": string | null,"details": string,"finance_at": string | null,"finance_by": string | null,"id": string,"needed_by": string | null,"priority": string,"project_id": string | null,"requester_id": string | null,"resolution": string | null,"status": string,"title": string,"updated_at": string,"can_see_ops_request": boolean | null
                  }
                  ComputedFields: "can_see_ops_request"
                  Insert: {
                    "amount"?: number | null,"assignee_id"?: string | null,"category": string,"ceo_at"?: string | null,"ceo_by"?: string | null,"code"?: string,"completed_at"?: string | null,"created_at"?: string,"decision_note"?: string | null,"department_id"?: string | null,"details"?: string,"finance_at"?: string | null,"finance_by"?: string | null,"id"?: string,"needed_by"?: string | null,"priority"?: string,"project_id"?: string | null,"requester_id"?: string | null,"resolution"?: string | null,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number | null,"assignee_id"?: string | null,"category"?: string,"ceo_at"?: string | null,"ceo_by"?: string | null,"code"?: string,"completed_at"?: string | null,"created_at"?: string,"decision_note"?: string | null,"department_id"?: string | null,"details"?: string,"finance_at"?: string | null,"finance_by"?: string | null,"id"?: string,"needed_by"?: string | null,"priority"?: string,"project_id"?: string | null,"requester_id"?: string | null,"resolution"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_requests_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_requests_ceo_by_fkey"
      columns: ["ceo_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_requests_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_requests_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_requests_finance_by_fkey"
      columns: ["finance_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_requests_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "ops_requests_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_requests_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_requests_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_sop_reads": {
                  Row: {
                    "employee_id": string,"read_at": string,"sop_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "employee_id": string,"read_at"?: string,"sop_id": string,"version": number
                  }
                  Update: {
                    "employee_id"?: string,"read_at"?: string,"sop_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_sop_reads_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_sop_reads_sop_id_fkey"
      columns: ["sop_id"]
isOneToOne: false
      referencedRelation: "ops_sops"
      referencedColumns: ["id"]
    }
                  ]
                },"ops_sops": {
                  Row: {
                    "body": string,"code": string,"created_at": string,"department_id": string | null,"id": string,"owner_id": string | null,"published_at": string | null,"review_due": string | null,"status": string,"summary": string | null,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"code"?: string,"created_at"?: string,"department_id"?: string | null,"id"?: string,"owner_id"?: string | null,"published_at"?: string | null,"review_due"?: string | null,"status"?: string,"summary"?: string | null,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "body"?: string,"code"?: string,"created_at"?: string,"department_id"?: string | null,"id"?: string,"owner_id"?: string | null,"published_at"?: string | null,"review_due"?: string | null,"status"?: string,"summary"?: string | null,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ops_sops_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_sops_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ops_sops_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_items": {
                  Row: {
                    "bank_account_name": string | null,"bank_account_no": string | null,"bank_name": string | null,"basic": number,"bonus": number,"created_at": string,"deduction_note": string | null,"department": string | null,"employee_id": string,"employee_name": string,"employee_no": string,"gross": number,"housing": number,"id": string,"job_title": string | null,"net": number,"nhf": number,"other_allowances": number,"other_deductions": number,"paye": number,"pension_employee": number,"pension_employer": number,"rent_relief": number,"run_id": string,"taxable_annual": number,"transport": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_account_name"?: string | null,"bank_account_no"?: string | null,"bank_name"?: string | null,"basic"?: number,"bonus"?: number,"created_at"?: string,"deduction_note"?: string | null,"department"?: string | null,"employee_id": string,"employee_name": string,"employee_no": string,"gross"?: number,"housing"?: number,"id"?: string,"job_title"?: string | null,"net"?: number,"nhf"?: number,"other_allowances"?: number,"other_deductions"?: number,"paye"?: number,"pension_employee"?: number,"pension_employer"?: number,"rent_relief"?: number,"run_id": string,"taxable_annual"?: number,"transport"?: number,"updated_at"?: string
                  }
                  Update: {
                    "bank_account_name"?: string | null,"bank_account_no"?: string | null,"bank_name"?: string | null,"basic"?: number,"bonus"?: number,"created_at"?: string,"deduction_note"?: string | null,"department"?: string | null,"employee_id"?: string,"employee_name"?: string,"employee_no"?: string,"gross"?: number,"housing"?: number,"id"?: string,"job_title"?: string | null,"net"?: number,"nhf"?: number,"other_allowances"?: number,"other_deductions"?: number,"paye"?: number,"pension_employee"?: number,"pension_employer"?: number,"rent_relief"?: number,"run_id"?: string,"taxable_annual"?: number,"transport"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payroll_items_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_items_run_id_fkey"
      columns: ["run_id"]
isOneToOne: false
      referencedRelation: "payroll_runs"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_runs": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"created_at": string,"decision_note": string | null,"headcount": number,"id": string,"note": string | null,"paid_at": string | null,"paid_by": string | null,"pay_date": string | null,"payment_reference": string | null,"period": string,"prepared_by": string | null,"status": Database["public"]['Enums']["payroll_status"],"submitted_at": string | null,"total_gross": number,"total_net": number,"total_nhf": number,"total_paye": number,"total_pension_employee": number,"total_pension_employer": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"decision_note"?: string | null,"headcount"?: number,"id"?: string,"note"?: string | null,"paid_at"?: string | null,"paid_by"?: string | null,"pay_date"?: string | null,"payment_reference"?: string | null,"period": string,"prepared_by"?: string | null,"status"?: Database["public"]['Enums']["payroll_status"],"submitted_at"?: string | null,"total_gross"?: number,"total_net"?: number,"total_nhf"?: number,"total_paye"?: number,"total_pension_employee"?: number,"total_pension_employer"?: number,"updated_at"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"decision_note"?: string | null,"headcount"?: number,"id"?: string,"note"?: string | null,"paid_at"?: string | null,"paid_by"?: string | null,"pay_date"?: string | null,"payment_reference"?: string | null,"period"?: string,"prepared_by"?: string | null,"status"?: Database["public"]['Enums']["payroll_status"],"submitted_at"?: string | null,"total_gross"?: number,"total_net"?: number,"total_nhf"?: number,"total_paye"?: number,"total_pension_employee"?: number,"total_pension_employer"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payroll_runs_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_runs_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_runs_prepared_by_fkey"
      columns: ["prepared_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_settings": {
                  Row: {
                    "id": boolean,"nhf_enabled": boolean,"nhf_rate": number,"pay_day": number,"pension_employee_rate": number,"pension_employer_rate": number,"pension_enabled": boolean,"rent_relief_cap": number,"rent_relief_rate": number,"tax_bands": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"nhf_enabled"?: boolean,"nhf_rate"?: number,"pay_day"?: number,"pension_employee_rate"?: number,"pension_employer_rate"?: number,"pension_enabled"?: boolean,"rent_relief_cap"?: number,"rent_relief_rate"?: number,"tax_bands"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "id"?: boolean,"nhf_enabled"?: boolean,"nhf_rate"?: number,"pay_day"?: number,"pension_employee_rate"?: number,"pension_employer_rate"?: number,"pension_enabled"?: boolean,"rent_relief_cap"?: number,"rent_relief_rate"?: number,"tax_bands"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"permissions": {
                  Row: {
                    "description": string | null,"key": string,"label": string,"module": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"key": string,"label": string,"module": string
                  }
                  Update: {
                    "description"?: string | null,"key"?: string,"label"?: string,"module"?: string
                  }
                  Relationships: [
                    
                  ]
                },"positions": {
                  Row: {
                    "created_at": string,"department_id": string | null,"designated_name": string | null,"employee_id": string | null,"id": string,"is_active": boolean,"responsibilities": string | null,"sort": number,"suggested_role_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"department_id"?: string | null,"designated_name"?: string | null,"employee_id"?: string | null,"id"?: string,"is_active"?: boolean,"responsibilities"?: string | null,"sort"?: number,"suggested_role_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"department_id"?: string | null,"designated_name"?: string | null,"employee_id"?: string | null,"id"?: string,"is_active"?: boolean,"responsibilities"?: string | null,"sort"?: number,"suggested_role_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "positions_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "positions_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "positions_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: true
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "positions_suggested_role_id_fkey"
      columns: ["suggested_role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"project_briefs": {
                  Row: {
                    "batch_id": string | null,"client_id": string | null,"client_name": string | null,"created_at": string,"created_by": string | null,"document": Json | null,"engagement_type": Database["public"]['Enums']["engagement_type"],"error": string | null,"id": string,"notes": string,"origin": Database["public"]['Enums']["engagement_origin"],"project_id": string | null,"revision_note": string | null,"status": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"client_id"?: string | null,"client_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"document"?: Json | null,"engagement_type": Database["public"]['Enums']["engagement_type"],"error"?: string | null,"id"?: string,"notes": string,"origin": Database["public"]['Enums']["engagement_origin"],"project_id"?: string | null,"revision_note"?: string | null,"status"?: string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "batch_id"?: string | null,"client_id"?: string | null,"client_name"?: string | null,"created_at"?: string,"created_by"?: string | null,"document"?: Json | null,"engagement_type"?: Database["public"]['Enums']["engagement_type"],"error"?: string | null,"id"?: string,"notes"?: string,"origin"?: Database["public"]['Enums']["engagement_origin"],"project_id"?: string | null,"revision_note"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_briefs_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_briefs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_briefs_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_briefs_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_briefs_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_department_notes": {
                  Row: {
                    "body": string,"department_id": string,"project_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"department_id": string,"project_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"department_id"?: string,"project_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_department_notes_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_department_notes_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_department_notes_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_department_notes_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_department_notes_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_department_notes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"project_documents": {
                  Row: {
                    "category": string,"client_visible": boolean,"created_at": string,"department_id": string | null,"description": string | null,"file_name": string | null,"id": string,"mime_type": string | null,"project_id": string,"size_bytes": number | null,"storage_path": string | null,"title": string,"updated_at": string,"uploaded_by": string | null,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string,"client_visible"?: boolean,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"file_name"?: string | null,"id"?: string,"mime_type"?: string | null,"project_id": string,"size_bytes"?: number | null,"storage_path"?: string | null,"title": string,"updated_at"?: string,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Update: {
                    "category"?: string,"client_visible"?: boolean,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"file_name"?: string | null,"id"?: string,"mime_type"?: string | null,"project_id"?: string,"size_bytes"?: number | null,"storage_path"?: string | null,"title"?: string,"updated_at"?: string,"uploaded_by"?: string | null,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_documents_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_documents_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_documents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_documents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_documents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_documents_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"project_financials": {
                  Row: {
                    "budget": number,"budget_status": Database["public"]['Enums']["approval_status"],"contract_value": number,"currency": string,"project_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "budget"?: number,"budget_status"?: Database["public"]['Enums']["approval_status"],"contract_value"?: number,"currency"?: string,"project_id": string,"updated_at"?: string
                  }
                  Update: {
                    "budget"?: number,"budget_status"?: Database["public"]['Enums']["approval_status"],"contract_value"?: number,"currency"?: string,"project_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_financials_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_financials_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_financials_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_fund_entries": {
                  Row: {
                    "amount": number,"created_at": string,"description": string,"entry_date": string,"id": string,"invoice_id": string | null,"kind": Database["public"]['Enums']["fund_entry_kind"],"milestone_id": string | null,"project_id": string,"recorded_by": string | null,"reference": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"description": string,"entry_date"?: string,"id"?: string,"invoice_id"?: string | null,"kind": Database["public"]['Enums']["fund_entry_kind"],"milestone_id"?: string | null,"project_id": string,"recorded_by"?: string | null,"reference"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"description"?: string,"entry_date"?: string,"id"?: string,"invoice_id"?: string | null,"kind"?: Database["public"]['Enums']["fund_entry_kind"],"milestone_id"?: string | null,"project_id"?: string,"recorded_by"?: string | null,"reference"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_fund_entries_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_fund_entries_milestone_id_fkey"
      columns: ["milestone_id"]
isOneToOne: false
      referencedRelation: "milestones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_fund_entries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_fund_entries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_fund_entries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_fund_entries_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"project_members": {
                  Row: {
                    "added_at": string,"employee_id": string,"project_id": string,"project_role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"employee_id": string,"project_id": string,"project_role"?: string
                  }
                  Update: {
                    "added_at"?: string,"employee_id"?: string,"project_id"?: string,"project_role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_members_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_members_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_members_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_members_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_termination_requests": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"project_id": string,"reason": string,"refund_amount": number | null,"requested_by_client": string | null,"status": Database["public"]['Enums']["approval_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"project_id": string,"reason": string,"refund_amount"?: number | null,"requested_by_client"?: string | null,"status"?: Database["public"]['Enums']["approval_status"]
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"project_id"?: string,"reason"?: string,"refund_amount"?: number | null,"requested_by_client"?: string | null,"status"?: Database["public"]['Enums']["approval_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_termination_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_termination_requests_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_termination_requests_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_termination_requests_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_termination_requests_requested_by_client_fkey"
      columns: ["requested_by_client"]
isOneToOne: false
      referencedRelation: "client_users"
      referencedColumns: ["id"]
    }
                  ]
                },"project_updates": {
                  Row: {
                    "author_id": string | null,"body": string | null,"client_visible": boolean,"created_at": string,"done": string | null,"id": string,"kind": string,"needed": string | null,"next": string | null,"project_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body"?: string | null,"client_visible"?: boolean,"created_at"?: string,"done"?: string | null,"id"?: string,"kind"?: string,"needed"?: string | null,"next"?: string | null,"project_id": string,"title": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string | null,"client_visible"?: boolean,"created_at"?: string,"done"?: string | null,"id"?: string,"kind"?: string,"needed"?: string | null,"next"?: string | null,"project_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_updates_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_updates_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "project_updates_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_updates_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "billing_model": Database["public"]['Enums']["billing_model"],"client_id": string | null,"client_portal_enabled": boolean,"code": string,"completed_at": string | null,"created_at": string,"created_by": string | null,"department_id": string | null,"description": string | null,"due_date": string | null,"engagement_type": Database["public"]['Enums']["engagement_type"],"handed_over_at": string | null,"id": string,"is_demo": boolean,"logo_url": string | null,"manager_id": string | null,"name": string,"origin": Database["public"]['Enums']["engagement_origin"],"priority": Database["public"]['Enums']["priority_level"],"report_frequency": string,"retainer_end": string | null,"retainer_fee": number | null,"retainer_paid_on": string | null,"retainer_reference": string | null,"retainer_start": string | null,"source_id": string | null,"source_type": string | null,"start_date": string | null,"status": Database["public"]['Enums']["project_status"],"updated_at": string,"warranty_days": number
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_model"?: Database["public"]['Enums']["billing_model"],"client_id"?: string | null,"client_portal_enabled"?: boolean,"code"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"engagement_type"?: Database["public"]['Enums']["engagement_type"],"handed_over_at"?: string | null,"id"?: string,"is_demo"?: boolean,"logo_url"?: string | null,"manager_id"?: string | null,"name": string,"origin"?: Database["public"]['Enums']["engagement_origin"],"priority"?: Database["public"]['Enums']["priority_level"],"report_frequency"?: string,"retainer_end"?: string | null,"retainer_fee"?: number | null,"retainer_paid_on"?: string | null,"retainer_reference"?: string | null,"retainer_start"?: string | null,"source_id"?: string | null,"source_type"?: string | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["project_status"],"updated_at"?: string,"warranty_days"?: number
                  }
                  Update: {
                    "billing_model"?: Database["public"]['Enums']["billing_model"],"client_id"?: string | null,"client_portal_enabled"?: boolean,"code"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"department_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"engagement_type"?: Database["public"]['Enums']["engagement_type"],"handed_over_at"?: string | null,"id"?: string,"is_demo"?: boolean,"logo_url"?: string | null,"manager_id"?: string | null,"name"?: string,"origin"?: Database["public"]['Enums']["engagement_origin"],"priority"?: Database["public"]['Enums']["priority_level"],"report_frequency"?: string,"retainer_end"?: string | null,"retainer_fee"?: number | null,"retainer_paid_on"?: string | null,"retainer_reference"?: string | null,"retainer_start"?: string | null,"source_id"?: string | null,"source_type"?: string | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["project_status"],"updated_at"?: string,"warranty_days"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_manager_id_fkey"
      columns: ["manager_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"device": string | null,"employee_id": string,"endpoint": string,"id": string,"last_used_at": string | null,"p256dh": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"device"?: string | null,"employee_id"?: string,"endpoint": string,"id"?: string,"last_used_at"?: string | null,"p256dh": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"device"?: string | null,"employee_id"?: string,"endpoint"?: string,"id"?: string,"last_used_at"?: string | null,"p256dh"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_key": string,"role_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_key": string,"role_id": string
                  }
                  Update: {
                    "permission_key"?: string,"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_key_fkey"
      columns: ["permission_key"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_system": boolean,"key": string,"name": string,"rank": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_system"?: boolean,"key": string,"name": string,"rank"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_system"?: boolean,"key"?: string,"name"?: string,"rank"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"staff_actions": {
                  Row: {
                    "acknowledged_at": string | null,"code": string,"completed_at": string | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"effective_on": string,"employee_id": string,"ends_on": string | null,"handover": NonNullable<Json>,"id": string,"kind": string,"last_working_day": string | null,"letter": string,"notice_days": number | null,"proposed_by": string | null,"query_id": string | null,"reason": string,"status": string,"updated_at": string,"with_pay": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"code"?: string,"completed_at"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"effective_on": string,"employee_id": string,"ends_on"?: string | null,"handover"?: NonNullable<Json>,"id"?: string,"kind": string,"last_working_day"?: string | null,"letter": string,"notice_days"?: number | null,"proposed_by"?: string | null,"query_id"?: string | null,"reason": string,"status"?: string,"updated_at"?: string,"with_pay"?: boolean
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"code"?: string,"completed_at"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"effective_on"?: string,"employee_id"?: string,"ends_on"?: string | null,"handover"?: NonNullable<Json>,"id"?: string,"kind"?: string,"last_working_day"?: string | null,"letter"?: string,"notice_days"?: number | null,"proposed_by"?: string | null,"query_id"?: string | null,"reason"?: string,"status"?: string,"updated_at"?: string,"with_pay"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_actions_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_actions_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_actions_proposed_by_fkey"
      columns: ["proposed_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_actions_query_id_fkey"
      columns: ["query_id"]
isOneToOne: false
      referencedRelation: "staff_queries"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_id_cards": {
                  Row: {
                    "card_no": string,"created_at": string,"employee_id": string,"expires_at": string,"id": string,"issued_at": string,"photo_url": string,"revoked_reason": string | null,"second_signature_path": string | null,"second_signer_name": string | null,"second_signer_title": string | null,"signature_path": string,"signed_by": string | null,"signer_name": string | null,"signer_title": string | null,"status": Database["public"]['Enums']["id_card_status"],"verify_token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_no"?: string,"created_at"?: string,"employee_id": string,"expires_at"?: string,"id"?: string,"issued_at"?: string,"photo_url": string,"revoked_reason"?: string | null,"second_signature_path"?: string | null,"second_signer_name"?: string | null,"second_signer_title"?: string | null,"signature_path": string,"signed_by"?: string | null,"signer_name"?: string | null,"signer_title"?: string | null,"status"?: Database["public"]['Enums']["id_card_status"],"verify_token"?: string
                  }
                  Update: {
                    "card_no"?: string,"created_at"?: string,"employee_id"?: string,"expires_at"?: string,"id"?: string,"issued_at"?: string,"photo_url"?: string,"revoked_reason"?: string | null,"second_signature_path"?: string | null,"second_signer_name"?: string | null,"second_signer_title"?: string | null,"signature_path"?: string,"signed_by"?: string | null,"signer_name"?: string | null,"signer_title"?: string | null,"status"?: Database["public"]['Enums']["id_card_status"],"verify_token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_id_cards_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_id_cards_signed_by_fkey"
      columns: ["signed_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_queries": {
                  Row: {
                    "closed_at": string | null,"closed_by": string | null,"code": string,"created_at": string,"details": string,"employee_id": string,"evidence_name": string | null,"evidence_path": string | null,"id": string,"incident_date": string | null,"issued_by": string | null,"lock_access": boolean,"locked_at": string | null,"locked_by": string | null,"outcome": string | null,"outcome_note": string | null,"policy_ref": string | null,"responded_at": string | null,"response": string | null,"response_due": string,"response_file_name": string | null,"response_file_path": string | null,"status": string,"subject": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"closed_by"?: string | null,"code"?: string,"created_at"?: string,"details": string,"employee_id": string,"evidence_name"?: string | null,"evidence_path"?: string | null,"id"?: string,"incident_date"?: string | null,"issued_by"?: string | null,"lock_access"?: boolean,"locked_at"?: string | null,"locked_by"?: string | null,"outcome"?: string | null,"outcome_note"?: string | null,"policy_ref"?: string | null,"responded_at"?: string | null,"response"?: string | null,"response_due": string,"response_file_name"?: string | null,"response_file_path"?: string | null,"status"?: string,"subject": string,"updated_at"?: string
                  }
                  Update: {
                    "closed_at"?: string | null,"closed_by"?: string | null,"code"?: string,"created_at"?: string,"details"?: string,"employee_id"?: string,"evidence_name"?: string | null,"evidence_path"?: string | null,"id"?: string,"incident_date"?: string | null,"issued_by"?: string | null,"lock_access"?: boolean,"locked_at"?: string | null,"locked_by"?: string | null,"outcome"?: string | null,"outcome_note"?: string | null,"policy_ref"?: string | null,"responded_at"?: string | null,"response"?: string | null,"response_due"?: string,"response_file_name"?: string | null,"response_file_path"?: string | null,"status"?: string,"subject"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_queries_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_queries_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_queries_issued_by_fkey"
      columns: ["issued_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_queries_locked_by_fkey"
      columns: ["locked_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_signatures": {
                  Row: {
                    "employee_id": string,"path": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "employee_id": string,"path": string,"updated_at"?: string
                  }
                  Update: {
                    "employee_id"?: string,"path"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_signatures_employee_id_fkey"
      columns: ["employee_id"]
isOneToOne: true
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"task_updates": {
                  Row: {
                    "attachments": NonNullable<Json>,"author_id": string | null,"body": string | null,"created_at": string,"file_name": string | null,"file_path": string | null,"id": string,"kind": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachments"?: NonNullable<Json>,"author_id"?: string | null,"body"?: string | null,"created_at"?: string,"file_name"?: string | null,"file_path"?: string | null,"id"?: string,"kind"?: string,"task_id": string
                  }
                  Update: {
                    "attachments"?: NonNullable<Json>,"author_id"?: string | null,"body"?: string | null,"created_at"?: string,"file_name"?: string | null,"file_path"?: string | null,"id"?: string,"kind"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_updates_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_updates_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "assignee_id": string | null,"completed_at": string | null,"created_at": string,"department_id": string | null,"description": string | null,"due_date": string | null,"id": string,"is_demo": boolean,"milestone_id": string | null,"parent_id": string | null,"position": number,"priority": Database["public"]['Enums']["priority_level"],"project_id": string | null,"reporter_id": string | null,"start_date": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"id"?: string,"is_demo"?: boolean,"milestone_id"?: string | null,"parent_id"?: string | null,"position"?: number,"priority"?: Database["public"]['Enums']["priority_level"],"project_id"?: string | null,"reporter_id"?: string | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assignee_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"due_date"?: string | null,"id"?: string,"is_demo"?: boolean,"milestone_id"?: string | null,"parent_id"?: string | null,"position"?: number,"priority"?: Database["public"]['Enums']["priority_level"],"project_id"?: string | null,"reporter_id"?: string | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_milestone_id_fkey"
      columns: ["milestone_id"]
isOneToOne: false
      referencedRelation: "milestones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "tasks_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                },"venture_reports": {
                  Row: {
                    "cash_at_hand": number | null,"challenges": string | null,"created_at": string,"entered_by": string | null,"expenses": number,"finance_note": string | null,"frequency": string,"highlights": string | null,"id": string,"key_figures": string | null,"net": number | null,"period_end": string,"period_start": string,"project_id": string,"received_via": string | null,"revenue": number,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["venture_report_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cash_at_hand"?: number | null,"challenges"?: string | null,"created_at"?: string,"entered_by"?: string | null,"expenses"?: number,"finance_note"?: string | null,"frequency": string,"highlights"?: string | null,"id"?: string,"key_figures"?: string | null,"net"?: never,"period_end": string,"period_start": string,"project_id": string,"received_via"?: string | null,"revenue"?: number,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["venture_report_status"],"updated_at"?: string
                  }
                  Update: {
                    "cash_at_hand"?: number | null,"challenges"?: string | null,"created_at"?: string,"entered_by"?: string | null,"expenses"?: number,"finance_note"?: string | null,"frequency"?: string,"highlights"?: string | null,"id"?: string,"key_figures"?: string | null,"net"?: never,"period_end"?: string,"period_start"?: string,"project_id"?: string,"received_via"?: string | null,"revenue"?: number,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["venture_report_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "venture_reports_entered_by_fkey"
      columns: ["entered_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venture_reports_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "venture_reports_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venture_reports_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venture_reports_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "home_departments": {
                  Row: {
                    "code": string,"company_id": string,"created_at": string,"description": string | null,"head_id": string | null,"id": string,"is_active": boolean,"name": string,"parent_id": string | null,"project_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                           "code"?: string | null,"company_id"?: string | null,"created_at"?: string | null,"description"?: string | null,"head_id"?: string | null,"id"?: string | null,"is_active"?: boolean | null,"name"?: string | null,"parent_id"?: string | null,"project_id"?: string | null,"updated_at"?: string | null
                         }
                        Update: {
                           "code"?: string | null,"company_id"?: string | null,"created_at"?: string | null,"description"?: string | null,"head_id"?: string | null,"id"?: string | null,"is_active"?: boolean | null,"name"?: string | null,"parent_id"?: string | null,"project_id"?: string | null,"updated_at"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "departments_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_head_fk"
      columns: ["head_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_fund_summary"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "departments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "project_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_fund_summary": {
                  Row: {
                    "balance": number | null,"paid_in": number | null,"project_id": string,"refunded": number | null,"utilised": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"project_overview": {
                  Row: {
                    "billing_model": Database["public"]['Enums']["billing_model"],"client_id": string | null,"client_portal_enabled": boolean,"code": string,"completed_at": string | null,"created_at": string,"created_by": string | null,"department_id": string | null,"description": string | null,"due_date": string | null,"engagement_type": Database["public"]['Enums']["engagement_type"],"handed_over_at": string | null,"id": string,"is_demo": boolean,"logo_url": string | null,"manager_id": string | null,"name": string,"origin": Database["public"]['Enums']["engagement_origin"],"priority": Database["public"]['Enums']["priority_level"],"progress": number | null,"report_frequency": string,"retainer_end": string | null,"retainer_fee": number | null,"retainer_paid_on": string | null,"retainer_reference": string | null,"retainer_start": string | null,"source_id": string | null,"source_type": string | null,"start_date": string | null,"status": Database["public"]['Enums']["project_status"],"task_done": number | null,"task_overdue": number | null,"task_total": number | null,"updated_at": string,"warranty_days": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "projects_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "home_departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_manager_id_fkey"
      columns: ["manager_id"]
isOneToOne: false
      referencedRelation: "employees"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "acknowledge_asset":
{ Args: { "p_asset": string }; Returns: undefined
                           },
"acknowledge_staff_action":
{ Args: { "p_action": string }; Returns: undefined
                           },
"add_group_members":
{ Args: { "p_conv": string,"p_members": (string)[] }; Returns: undefined
                           },
"add_incident_action":
{ Args: { "p_due": string,"p_incident": string,"p_owner": string,"p_title": string }; Returns: string
                           },
"add_ops_request_note":
{ Args: { "p_body": string,"p_request": string }; Returns: undefined
                           },
"annual_leave_used":
{ Args: { "emp": string,"yr": number }; Returns: number
                           },
"apply_staff_actions":
{ Args: Record<PropertyKey, never>; Returns: {
              "change": string,"employee_id": string
            }[]
                           },
"approve_ops_request":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_request": string }; Returns: string
                           },
"archive_visible":
{ Args: { "p_project": string,"p_visibility": string }; Returns: boolean
                           },
"assign_ops_request":
{ Args: { "p_assignee": string,"p_request": string }; Returns: undefined
                           },
"can_access_conversation":
{ Args: { "cid": string }; Returns: boolean
                           },
"can_add_document":
{ Args: { "p_category": string,"p_project": string }; Returns: boolean
                           },
"can_approve_task":
{ Args: { "p_task": string }; Returns: boolean
                           },
"can_bizdev":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_edit_dept_notes":
{ Args: { "p_dept": string,"p_project": string }; Returns: boolean
                           },
"can_edit_sop":
{ Args: { "p_department": string,"p_owner": string }; Returns: boolean
                           },
"can_manage_archive_folder":
{ Args: { "fid": string }; Returns: boolean
                           },
"can_manage_checklist":
{ Args: { "p_creator": string,"p_department": string }; Returns: boolean
                           },
"can_manage_project":
{ Args: { "pid": string }; Returns: boolean
                           },
"can_publish_company_doc":
{ Args: { "p_audience": string,"p_dept": string }; Returns: boolean
                           },
"can_run_incident":
{ Args: { "i": Omit<Database["public"]['Tables']["ops_incidents"]['Row'], Database["public"]['Tables']["ops_incidents"]['ComputedFields']> }; Returns: boolean
                           },
"can_run_staff_actions":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_see_archive_folder":
{ Args: { "fid": string }; Returns: boolean
                           },
"can_see_document":
{ Args: { "p_category": string,"p_project": string }; Returns: boolean
                           },
"can_see_incident":
{ Args: { "i": Omit<Database["public"]['Tables']["ops_incidents"]['Row'], Database["public"]['Tables']["ops_incidents"]['ComputedFields']> }; Returns: boolean
                           },
"can_see_ops_request":
{ Args: { "r": Omit<Database["public"]['Tables']["ops_requests"]['Row'], Database["public"]['Tables']["ops_requests"]['ComputedFields']> }; Returns: boolean
                           },
"can_see_staff_case":
{ Args: { "p_employee": string,"p_issuer": string }; Returns: boolean
                           },
"can_speak_for_department":
{ Args: { "p_department": string }; Returns: boolean
                           },
"can_use_briefs":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_view_meeting":
{ Args: { "mid": string }; Returns: boolean
                           },
"can_view_project":
{ Args: { "pid": string }; Returns: boolean
                           },
"can_work_on_task":
{ Args: { "p_task": string }; Returns: boolean
                           },
"ceo_people":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"client_can_view_project":
{ Args: { "pid": string }; Returns: boolean
                           },
"close_query_no_action":
{ Args: { "p_note": string,"p_query": string }; Returns: undefined
                           },
"company_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"complete_ops_request":
{ Args: { "p_request": string,"p_resolution": string }; Returns: undefined
                           },
"conversation_audience":
{ Args: { "cid": string }; Returns: string[]
                           },
"conversation_people":
{ Args: { "p_conv": string }; Returns: {
              "avatar_url": string,"first_name": string,"id": string,"job_title": string,"last_name": string
            }[]
                           },
"create_group":
{ Args: { "p_members": (string)[],"p_name": string }; Returns: string
                           },
"current_client_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_employee_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"decide_approval":
{ Args: { "p_approve": boolean,"p_comment": string,"p_id": string }; Returns: undefined
                           },
"decide_expense_claim":
{ Args: { "p_approve": boolean,"p_claim": string,"p_note"?: string }; Returns: undefined
                           },
"decide_payroll":
{ Args: { "p_approve": boolean,"p_note": string,"p_run": string }; Returns: undefined
                           },
"decide_staff_action":
{ Args: { "p_action": string,"p_approve": boolean,"p_note"?: string }; Returns: undefined
                           },
"decide_termination":
{ Args: { "p_approve": boolean,"p_id": string,"p_note": string }; Returns: number
                           },
"decline_ops_request":
{ Args: { "p_note": string,"p_request": string }; Returns: undefined
                           },
"delete_employee":
{ Args: { "p_confirm_name": string,"p_employee": string }; Returns: string
                           },
"end_call":
{ Args: { "p_call": string }; Returns: undefined
                           },
"end_contract":
{ Args: { "p_contract": string,"p_note": string }; Returns: undefined
                           },
"ensure_channels":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"finance_txn_is_system":
{ Args: { "p_category": string }; Returns: boolean
                           },
"has_permission":
{ Args: { "perm": string }; Returns: boolean
                           },
"home_company_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"hr_people":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"is_active_employee":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_ceo":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_home_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_leadership":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_ops_dept_lead":
{ Args: { "p_department": string }; Returns: boolean
                           },
"is_ops_desk":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_project_member":
{ Args: { "pid": string }; Returns: boolean
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"issue_contract":
{ Args: { "p_details"?: Json,"p_duties": string,"p_employee": string,"p_ends": string,"p_kind": string,"p_letter": string,"p_pay_amount": number,"p_pay_basis": string,"p_starts": string }; Returns: string
                           },
"issue_query":
{ Args: { "p_details": string,"p_employee": string,"p_evidence_name"?: string,"p_evidence_path"?: string,"p_hours"?: number,"p_incident"?: string,"p_lock"?: boolean,"p_policy"?: string,"p_subject": string }; Returns: string
                           },
"lagos_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"leave_group":
{ Args: { "p_conv": string }; Returns: undefined
                           },
"mark_conversation_read":
{ Args: { "p_conv": string }; Returns: undefined
                           },
"mark_payroll_paid":
{ Args: { "p_paid_on": string,"p_reference": string,"p_run": string }; Returns: undefined
                           },
"mark_sop_read":
{ Args: { "p_sop": string }; Returns: undefined
                           },
"missing_staff_details":
{ Args: { "p_employee": string }; Returns: (string)[]
                           },
"move_asset":
{ Args: { "p_asset": string,"p_condition"?: string,"p_employee"?: string,"p_kind": string,"p_note"?: string }; Returns: undefined
                           },
"my_access_locked":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_company_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_conversations":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"kind": Database["public"]['Enums']["conversation_kind"],"last_body": string,"last_message_at": string,"last_sender": string,"member_count": number,"other_id": string,"subtitle": string,"title": string,"unread": number
            }[]
                           },
"my_department_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_desk_departments":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"my_due_followups":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"my_hr_matters":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"my_permissions":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"my_unread_messages":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"notify":
{ Args: { "nbody": string,"nlink": string,"ntitle": string,"ntype": string,"recipient": string }; Returns: undefined
                           },
"open_desk":
{ Args: { "p_department": string,"p_employee"?: string,"p_other_department"?: string }; Returns: string
                           },
"open_direct":
{ Args: { "p_other": string }; Returns: string
                           },
"ops_period_start":
{ Args: { "p_day": string,"p_frequency": string }; Returns: string
                           },
"ops_todo":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"pay_expense_claim":
{ Args: { "p_claim": string,"p_paid_on"?: string,"p_reference": string }; Returns: string
                           },
"payroll_has_my_item":
{ Args: { "p_run": string }; Returns: boolean
                           },
"payroll_is_released":
{ Args: { "p_run": string }; Returns: boolean
                           },
"people_with":
{ Args: { "p_permission": string }; Returns: string[]
                           },
"portal_project_contacts":
{ Args: { "pid": string }; Returns: {
              "email": string,"full_name": string,"job_title": string,"project_role": string
            }[]
                           },
"portal_project_meetings":
{ Args: { "pid": string }; Returns: {
              "agenda": string,"cancelled_at": string,"ends_at": string,"id": string,"join_url": string,"location": string,"starts_at": string,"title": string
            }[]
                           },
"project_balance":
{ Args: { "pid": string }; Returns: number
                           },
"project_folder":
{ Args: { "p_name": string }; Returns: string
                           },
"propose_staff_action":
{ Args: { "p_effective": string,"p_employee": string,"p_ends"?: string,"p_kind": string,"p_last_day"?: string,"p_letter": string,"p_notice_days"?: number,"p_query"?: string,"p_reason": string,"p_with_pay"?: boolean }; Returns: string
                           },
"push_keys":
{ Args: Record<PropertyKey, never>; Returns: {
              "private_key": string,"public_key": string,"webhook_secret": string
            }[]
                           },
"push_set_vapid":
{ Args: { "p_private": string,"p_public": string }; Returns: string
                           },
"record_retainer_payment":
{ Args: { "p_amount": number,"p_paid_on": string,"p_reference": string,"pid": string }; Returns: undefined
                           },
"report_incident":
{ Args: { "p_category": string,"p_description": string,"p_immediate"?: string,"p_location"?: string,"p_occurred_at": string,"p_project"?: string,"p_severity": string,"p_title": string }; Returns: string
                           },
"respond_to_query":
{ Args: { "p_file_name"?: string,"p_file_path"?: string,"p_query": string,"p_response": string }; Returns: undefined
                           },
"review_task":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_task": string }; Returns: undefined
                           },
"save_asset":
{ Args: { "p_brand_model": string,"p_category": string,"p_condition": string,"p_id": string,"p_location": string,"p_name": string,"p_notes": string,"p_purchase_date": string,"p_serial": string,"p_value": number }; Returns: string
                           },
"save_checklist":
{ Args: { "p_active": boolean,"p_assignee": string,"p_department": string,"p_frequency": string,"p_id": string,"p_items": Json,"p_sop": string,"p_title": string }; Returns: string
                           },
"save_sop":
{ Args: { "p_body": string,"p_department": string,"p_id": string,"p_review_due": string,"p_status": string,"p_summary": string,"p_title": string }; Returns: string
                           },
"set_incident_action":
{ Args: { "p_action": string,"p_done": boolean,"p_remove"?: boolean }; Returns: undefined
                           },
"set_project_logo_admin":
{ Args: { "p_project": string,"p_url"?: string }; Returns: undefined
                           },
"set_query_lock":
{ Args: { "p_lock": boolean,"p_query": string }; Returns: undefined
                           },
"staff_relations_todo":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"start_call":
{ Args: { "p_conversation": string,"p_kind": string }; Returns: string
                           },
"submit_ops_request":
{ Args: { "p_amount"?: number,"p_category": string,"p_details": string,"p_needed_by"?: string,"p_priority"?: string,"p_project"?: string,"p_title": string }; Returns: string
                           },
"submit_resignation":
{ Args: { "p_last_day": string,"p_letter": string,"p_reason": string }; Returns: string
                           },
"submit_task":
{ Args: { "p_files"?: Json,"p_note": string,"p_task": string }; Returns: string
                           },
"tick_checklist":
{ Args: { "p_checklist": string,"p_complete"?: boolean,"p_note"?: string,"p_ticked": Json }; Returns: undefined
                           },
"touch_presence":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"update_exit_checklist":
{ Args: { "p_action": string,"p_complete"?: boolean,"p_items": Json }; Returns: undefined
                           },
"update_incident":
{ Args: { "p_incident": string,"p_owner": string,"p_resolution": string,"p_root_cause": string,"p_status": string }; Returns: undefined
                           },
"update_my_profile":
{ Args: { "p_bio": string,"p_phone": string }; Returns: undefined
                           },
"withdraw_ops_request":
{ Args: { "p_request": string }; Returns: undefined
                           },
"withdraw_query":
{ Args: { "p_note": string,"p_query": string }; Returns: undefined
                           },
"withdraw_staff_action":
{ Args: { "p_action": string }; Returns: undefined
                           },
"working_days":
{ Args: { "d1": string,"d2": string }; Returns: number
                           }
          }
          Enums: {
            "approval_status": "pending"|"approved"|"rejected","billing_model": "per_scope"|"retainer","conversation_kind": "direct"|"group"|"department"|"project"|"company"|"desk","employment_status": "active"|"probation"|"on_leave"|"suspended"|"exited","employment_type": "full_time"|"part_time"|"contract"|"intern","engagement_origin": "pitched"|"inbound"|"internal","engagement_type": "venture"|"partnership"|"client_delivery"|"internal","fund_entry_kind": "deposit"|"drawdown"|"refund"|"reversal","id_card_status": "active"|"replaced"|"revoked","invitation_status": "pending"|"accepted"|"revoked","invoice_status": "draft"|"sent"|"partially_paid"|"paid"|"overdue"|"void","kyc_status": "missing"|"submitted"|"approved"|"rejected","lead_stage": "new"|"contacted"|"discovery"|"proposal"|"negotiation"|"won"|"lost","leave_status": "pending"|"approved"|"rejected"|"cancelled","leave_type": "annual"|"sick"|"compassionate"|"unpaid","milestone_status": "pending"|"in_progress"|"completed","payroll_status": "draft"|"submitted"|"approved"|"paid"|"cancelled","priority_level": "low"|"medium"|"high"|"critical","project_status": "planning"|"active"|"on_hold"|"completed"|"cancelled","task_status": "todo"|"in_progress"|"review"|"blocked"|"done","txn_type": "income"|"expense","venture_report_status": "submitted"|"reviewed"|"queried"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "approval_status": ["pending", "approved", "rejected"],"billing_model": ["per_scope", "retainer"],"conversation_kind": ["direct", "group", "department", "project", "company", "desk"],"employment_status": ["active", "probation", "on_leave", "suspended", "exited"],"employment_type": ["full_time", "part_time", "contract", "intern"],"engagement_origin": ["pitched", "inbound", "internal"],"engagement_type": ["venture", "partnership", "client_delivery", "internal"],"fund_entry_kind": ["deposit", "drawdown", "refund", "reversal"],"id_card_status": ["active", "replaced", "revoked"],"invitation_status": ["pending", "accepted", "revoked"],"invoice_status": ["draft", "sent", "partially_paid", "paid", "overdue", "void"],"kyc_status": ["missing", "submitted", "approved", "rejected"],"lead_stage": ["new", "contacted", "discovery", "proposal", "negotiation", "won", "lost"],"leave_status": ["pending", "approved", "rejected", "cancelled"],"leave_type": ["annual", "sick", "compassionate", "unpaid"],"milestone_status": ["pending", "in_progress", "completed"],"payroll_status": ["draft", "submitted", "approved", "paid", "cancelled"],"priority_level": ["low", "medium", "high", "critical"],"project_status": ["planning", "active", "on_hold", "completed", "cancelled"],"task_status": ["todo", "in_progress", "review", "blocked", "done"],"txn_type": ["income", "expense"],"venture_report_status": ["submitted", "reviewed", "queried"]
          }
        }
} as const
