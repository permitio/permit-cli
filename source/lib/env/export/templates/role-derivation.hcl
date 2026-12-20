{{#each derivations}}
resource "permitio_role_derivation" "{{label}}" {
  role        = permitio_role.{{role}}.key
  on_resource = permitio_resource.{{onResource}}.key
  to_role     = permitio_role.{{toRole}}.key
  resource    = permitio_resource.{{resource}}.key
  linked_by   = permitio_relation.{{linkedBy}}.key
}
{{/each}}
