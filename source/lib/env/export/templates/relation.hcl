{{#each relations}}
resource "permitio_relation" "{{label}}" {
  key              = {{quote key}}
  name             = {{quote name}}
{{#if description}}
  description      = {{quote description}}
{{/if}}
  subject_resource = permitio_resource.{{subject}}.key
  object_resource  = permitio_resource.{{object}}.key
}
{{/each}}
