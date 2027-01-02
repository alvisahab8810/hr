# Viralon tag server: setting it up on the VPS

1. Hostinger DNS: two A records, `data` and `data-preview`, both pointing to the VPS (the same IP as viralon.in). Wait until `ping data.viralon.in` shows that IP.
2. On the VPS, check that the two ports are free. This should print nothing:

       ss -ltn | grep -E ':(8095|8096) '

3. Put the files in place:

       mkdir -p /opt/viralon-sgtm && cd /opt/viralon-sgtm
       # copy docker-compose.yml here
       nano .env        # one line: CONTAINER_CONFIG=<from Ishan>
       chmod 600 .env
       docker compose up -d

4. Nginx:

       # AlmaLinux/CentOS keep site files in conf.d; Ubuntu uses sites-available + sites-enabled
       cp nginx-viralon-sgtm.conf /etc/nginx/conf.d/viralon-sgtm.conf
       nginx -t && systemctl reload nginx
       certbot --nginx -d data.viralon.in -d data-preview.viralon.in

5. Both of these should show `ok`:
   - https://data.viralon.in/healthz
   - https://data-preview.viralon.in/healthz

6. In the HQ project's `.env` on the VPS add the line below, then restart HQ:

       GA4_API_SECRET=<from Ishan>

   Only while testing with Ishan, also add `GTM_PREVIEW_HEADER=<from the GTM preview window>`. Remove it afterwards and restart again.
