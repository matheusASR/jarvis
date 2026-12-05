-- Run once in a configured project. Create jarvis_project_url and jarvis_scheduler_token in Vault first.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('jarvis-reminders','* * * * *',$$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'jarvis_project_url')
      || '/functions/v1/deliver-reminders',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-jarvis-scheduler',(select decrypted_secret from vault.decrypted_secrets where name = 'jarvis_scheduler_token')
    ),
    body := '{}'::jsonb
  );
$$);
select cron.schedule('jarvis-reminder-cleanup','17 4 * * *',$$
  delete from public.push_deliveries where due_at < now() - interval '30 days';
$$);
