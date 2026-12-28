{{#each derivations}}
resource "permitio_role_derivation" "{{label}}" {
  role        = permitio_role.{{role}}.key
  on_resource = permitio_resource.{{onResource}}.key
  to_role     = permitio_role.{{toRole}}.key
  resource    = permitio_resource.{{resource}}.key
  linked_by   = permitio_relation.{{linkedBy}}.key
}
{{/each}}
{{#each conditions}}
resource "permitio_role_derivation_conditions" "{{role}}" {
  resource                  = permitio_resource.{{resource}}.key
  role                      = permitio_role.{{role}}.key
  no_direct_roles_on_object = true
  depends_on                = [{{#each dependencies}}permitio_role_derivation.{{this}}{{#unless @last}}, {{/unless}}{{/each}}]
}
{{/each}}
