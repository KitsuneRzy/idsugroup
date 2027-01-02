-- Three-layer approval workflow: employee -> admin -> manager.
-- Keep existing records; route new leave and correction requests directly to admin.
DO $migration$
DECLARE
  v_def text;
  v_old text;
BEGIN
  v_def := pg_get_functiondef('private.route_new_leave_request()'::regprocedure);
  v_old := $old$  SELECT EXISTS (
    SELECT 1
    FROM public.user_unit_access a
    JOIN public.profiles h ON h.id = a.user_id
    WHERE a.unit_code = NEW.unit_code
      AND h.role = 'unit_head'
      AND h.active = TRUE
      AND h.device_revoked = FALSE
  ) INTO v_has_head;

  IF v_has_head THEN
    NEW.workflow_status := 'PENDING_HEAD';
  ELSE
    NEW.workflow_status := 'PENDING_ADMIN';
  END IF;$old$;
  IF position(v_old in v_def) > 0 THEN
    v_def := replace(v_def, v_old, '  NEW.workflow_status := ''PENDING_ADMIN'';');
    EXECUTE v_def;
  ELSIF position('NEW.workflow_status := ''PENDING_ADMIN''' in v_def) = 0 THEN
    RAISE EXCEPTION 'Leave routing function changed; migration stopped safely';
  END IF;

  v_def := pg_get_functiondef('private.prepare_attendance_correction_request()'::regprocedure);
  v_old := $old$  SELECT EXISTS (
    SELECT 1 FROM public.user_unit_access a
    JOIN public.profiles h ON h.id=a.user_id
    WHERE a.unit_code=v_unit_code AND h.role='unit_head' AND h.active=TRUE AND h.device_revoked=FALSE
  ) INTO v_has_head;
  NEW.workflow_status:=CASE WHEN v_has_head THEN 'PENDING_HEAD' ELSE 'PENDING_ADMIN' END;$old$;
  IF position(v_old in v_def) > 0 THEN
    v_def := replace(v_def, v_old, '  NEW.workflow_status := ''PENDING_ADMIN'';');
    EXECUTE v_def;
  ELSIF position('NEW.workflow_status := ''PENDING_ADMIN''' in v_def) = 0 THEN
    RAISE EXCEPTION 'Correction routing function changed; migration stopped safely';
  END IF;
END
$migration$;

-- Safely move any older requests waiting on a removed head layer to admin.
UPDATE public.leave_requests
SET workflow_status = 'PENDING_ADMIN'
WHERE workflow_status = 'PENDING_HEAD';

UPDATE public.attendance_correction_requests
SET workflow_status = 'PENDING_ADMIN'
WHERE workflow_status = 'PENDING_HEAD';
