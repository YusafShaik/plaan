package com.mandren;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class MandrenApplication {

	public static void main(String[] args) {
		SpringApplication.run(MandrenApplication.class, args);
	}

}
