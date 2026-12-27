package com.example.myproject;

import io.permit.client.Permit;
import io.permit.client.Resource;
import io.permit.client.User;
import io.permit.client.model.UserCreate;
import io.permit.client.model.UserRead;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@SpringBootApplication
public class DemoApplication {

    final Permit permit;
    final UserRead user;

    public DemoApplication() {
        // init the permit SDK
        this.permit = Permit.builder()
            .apiKey(System.getenv("PERMIT_API_KEY"))
            .pdpUrl("http://localhost:7766")
            .build();

        // typically you would sync a user to the permission system
        // and assign an initial role when the user signs up to the system
        this.user = permit.users().sync(
            // the user "key" is any id that identifies the user uniquely
            // but is typically taken straight from the user JWT 'sub' claim
            UserCreate.builder("{{USER_ID}}")
{{#if EMAIL}}
                .email("{{EMAIL}}")
{{/if}}
{{#if FIRST_NAME}}
                .firstName("{{FIRST_NAME}}")
{{/if}}
{{#if LAST_NAME}}
                .lastName("{{LAST_NAME}}")
{{/if}}
                .build()
        ).user();

        // you can use this api call to assign a role when a user first logs in
        // (UserRoleCreate is in the package io.permit.client.model)
        // permit.users().assignRole(user.key(),
        //     UserRoleCreate.builder("<ROLE KEY>")
        //         .tenant("<TENANT KEY>").build());
    }

    @GetMapping("/")
    ResponseEntity<String> home() {
        // is 'user' allowed to do 'action' on 'resource'?
        // the user *key* identifies the user in a check
        User user = User.of(this.user.key());
        String action = "{{ACTIONS}}";
        Resource resource = Resource.of("{{RESOURCES}}");
        // you can set a specific tenant for the permission check
        // resource = resource.inTenant("<TENANT KEY>");

        // to run a permission check, use permit.check()
        // without a decision it throws an exception, and the app answers 500
        boolean permitted = permit.check(user, action, resource);

        if (permitted) {
            return ResponseEntity.status(HttpStatus.OK).body(
                "{{USER_NAME}} is PERMITTED to {{ACTIONS}} {{RESOURCES}}!"
            );
        } else {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(
                "{{USER_NAME}} is NOT PERMITTED to {{ACTIONS}} {{RESOURCES}}!"
            );
        }
    }

    public static void main(String[] args) {
        // listen on this machine only
        System.setProperty("server.address", "127.0.0.1");
        SpringApplication.run(DemoApplication.class, args);
    }
}
