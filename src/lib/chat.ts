/** Columns to load for a chat message, including any attachment and the department it was sent for.
 *  Kept outside the browser-only chat component so server pages can use the real value. */
export const MSG_COLUMNS = "id,conversation_id,sender_id,body,created_at,edited_at,deleted_at,attachment_path,attachment_name,attachment_type,attachment_size,attachment_kind,duration_ms,as_department_id,reply_to_id";
