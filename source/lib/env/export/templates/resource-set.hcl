{{#each sets}}
resource "permitio_resource_set" "{{label}}" {
  name        = {{quote name}}
  key         = {{quote key}}
  resource    = permitio_resource.{{resource}}.key
  conditions  = {{jsonencode conditions}}
{{#if description}}
  description = {{quote description}}
{{/if}}
{{#if parent}}
  parent_id   = permitio_resource_set.{{parent}}.id
{{/if}}
  depends_on  = [
    permitio_resource.{{resource}}
  ]
}
{{/each}}
