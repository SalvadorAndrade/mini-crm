# PostgreSQL of the portable deployment: the official image plus the first-start role setup (init/10-roles.sh), baked in
# so that it does not depend on a bind mount of the checkout (Docker Desktop does not share every host path).
# check-env.sh runs before the official entrypoint and refuses missing, weak or placeholder passwords.
FROM postgres:17-alpine
COPY --chmod=755 init/ /docker-entrypoint-initdb.d/
COPY --chmod=755 check-env.sh /usr/local/bin/crm-check-env.sh
ENTRYPOINT ["crm-check-env.sh"]
# Setting ENTRYPOINT resets the CMD inherited from the base image.
CMD ["postgres"]
