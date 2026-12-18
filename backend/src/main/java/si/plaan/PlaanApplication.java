package si.plaan;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class PlaanApplication {

	public static void main(String[] args) {
		SpringApplication.run(PlaanApplication.class, args);
	}

}
